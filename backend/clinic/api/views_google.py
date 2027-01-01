"""Signing in with Google, the same way on the website and in the Android app.

The browser goes to Google and back here. This server asks Google who it was, then hands the page a
code that works once. Only the page that started can use it, because it alone knows the `verifier`.
A staff account opens only for an address in the private STAFF_GOOGLE setting.
"""

import base64
import hashlib
import json
import logging
import secrets
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from django.conf import settings
from django.core import signing
from django.core.cache import cache
from django.db import transaction
from django.http import HttpResponse
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from config.settings import google_address

from ..models import Patient, User
from ..services import demo_space
from ..services.errors import RuleError
from . import auth, present

log = logging.getLogger("clinic.setup")
SALT = "google-sign-in"
APP_LINK = "io.github.vasiharanb.carequeue://signin"


def ready():
    return bool(settings.LIVE_CLINIC and settings.GOOGLE_CLIENT_ID and settings.GOOGLE_CLIENT_SECRET)


def back(request):
    return request.build_absolute_uri("/api/auth/google/done")


def go(url):
    # Django's own redirect refuses the app's link, so the header is written here.
    response = HttpResponse(status=302)
    response["Location"] = url
    return response


def finish(app, **result):
    """Back to the page. After a #, so the code is never sent to a server or kept in its log."""
    return go(f"{APP_LINK if app else '/signin'}#{urlencode(result)}")


class GoogleView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"


class StartInput(serializers.Serializer):
    challenge = serializers.RegexField(r"^[0-9a-f]{64}$")
    staff = serializers.BooleanField(default=False)
    app = serializers.BooleanField(default=False)
    language = serializers.ChoiceField(["en", "ta"], default="en")


class Start(GoogleView):
    def get(self, request):
        if not ready():
            raise RuleError("google_off", 404)
        data = StartInput(data=request.query_params)
        data.is_valid(raise_exception=True)
        return go("https://accounts.google.com/o/oauth2/v2/auth?" + urlencode({
            "client_id": settings.GOOGLE_CLIENT_ID, "redirect_uri": back(request), "response_type": "code",
            "scope": "openid email profile", "prompt": "select_account", "hl": data.validated_data["language"],
            "state": signing.dumps(dict(data.validated_data), salt=SALT),
        }))


def ask_google(code, redirect):
    """Who signed in. The reply comes straight from Google over HTTPS, so its signature needs no check."""
    body = urlencode({
        "code": code, "client_id": settings.GOOGLE_CLIENT_ID, "client_secret": settings.GOOGLE_CLIENT_SECRET,
        "redirect_uri": redirect, "grant_type": "authorization_code",
    }).encode()
    with urlopen(Request("https://oauth2.googleapis.com/token", data=body), timeout=12) as reply:
        middle = json.load(reply)["id_token"].split(".")[1]
    who = json.loads(base64.urlsafe_b64decode(middle + "=" * (-len(middle) % 4)))
    if who["aud"] != settings.GOOGLE_CLIENT_ID or who["iss"] not in ("https://accounts.google.com", "accounts.google.com"):
        raise ValueError("not ours")
    return who


def account(who, staff, language, hospital):
    """The account for this Google person, or None. Only a listed address ever opens a staff account."""
    verified = who.get("email_verified") is True
    username = settings.STAFF_GOOGLE.get(google_address(who.get("email", ""))) if verified else None
    if username:
        user = User.objects.filter(username=username, is_active=True).exclude(role="patient").first()
        if not user:
            log.warning("Google staff sign-in refused: the address is listed, but its username has no staff account")
        return user
    if staff:
        log.warning("Google staff sign-in refused: %s, %s on the list",
                    "address not listed" if verified else "address not verified", len(settings.STAFF_GOOGLE))
        return None
    with transaction.atomic():
        name = (who.get("name") or "Patient")[:80]
        user, made = User.objects.get_or_create(google_id=who["sub"], defaults={
            "username": f"google-{who['sub']}", "hospital": hospital, "display_name": name, "language": language,
            "role": "patient", "password": "!",
        })
        if made:
            Patient.objects.create(hospital=hospital, user=user, name=name)
    return user if user.is_active else None


class Done(GoogleView):
    def get(self, request):
        try:
            state = signing.loads(request.query_params.get("state", ""), salt=SALT, max_age=600)
        except signing.BadSignature:
            return finish(False, error="google_failed")
        app = state["app"]
        if not ready() or "code" not in request.query_params:
            return finish(app, error="google_failed")
        try:
            who = ask_google(request.query_params["code"], back(request))
        except Exception as error:  # Google said no, or could not be reached.
            log.warning("Google sign-in failed: %s", f"{type(error).__name__} {getattr(error, 'code', '')}".strip())
            return finish(app, error="google_failed")
        user = account(who, state["staff"], state["language"], demo_space.hospital(request))
        if not user:
            if not state["staff"]:
                return finish(app, error="google_failed")
            # Their own address, shown back to them, because a browser often holds more than one Google account.
            return finish(app, error="google_not_staff", address=who.get("email", ""))
        code = secrets.token_urlsafe(32)
        cache.set(f"google:{code}", [user.id, state["challenge"]], 120)
        return finish(app, code=code)


class FinishInput(serializers.Serializer):
    code = serializers.CharField(max_length=100)
    verifier = serializers.CharField(max_length=100)


class Finish(GoogleView):
    def post(self, request):
        data = FinishInput(data=request.data)
        data.is_valid(raise_exception=True)
        d = data.validated_data
        key = f"google:{d['code']}"
        found = cache.get(key)
        cache.delete(key)
        if not found or not secrets.compare_digest(hashlib.sha256(d["verifier"].encode()).hexdigest(), found[1]):
            raise RuleError("google_failed", 400)
        user = User.objects.select_related("hospital").get(pk=found[0], is_active=True)
        return Response({"token": auth.issue(user), "user": present.user(user)})
