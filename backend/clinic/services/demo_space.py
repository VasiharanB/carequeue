"""Public demo only: every visitor gets a made-up clinic of their own.

Strangers never see each other's typing, and nobody can spoil another person's demo.
The visitor is known by a random cookie. A clinic is deleted a day after it was last used,
and the oldest go first when there are too many.
"""

import re
import secrets
from datetime import timedelta

from django.conf import settings
from django.db import connection, transaction
from django.utils import timezone

from .. import clock
from ..models import Appointment, Doctor, Hospital
from .errors import RuleError

COOKIE = "carequeue_demo"
LIFE = timedelta(days=1)
MOST = 200


def give_cookie(request, response):
    """The page itself hands out the cookie. The first API call then makes the clinic."""
    if settings.PUBLIC_DEMO and not _key(request):
        response.set_cookie(
            COOKIE, secrets.token_urlsafe(24), max_age=LIFE, httponly=True, samesite="Lax", secure=settings.HTTPS
        )
    return response


def _key(request):
    key = request.COOKIES.get(COOKIE, "")
    return key if re.fullmatch(r"[\w-]{32}", key) else None


def hospital(request):
    """The clinic for someone who has not signed in."""
    if not settings.PUBLIC_DEMO:
        return Hospital.objects.order_by("id").first()
    key = _key(request)
    if not key:
        raise RuleError("cookies_off", 400)
    found = Hospital.objects.filter(demo_space=key).first() or _make(key)
    if timezone.now() - found.demo_used_at > timedelta(minutes=10):
        found.demo_used_at = timezone.now()
        found.save(update_fields=["demo_used_at"])
    clock.use(found)
    return found


def _make(key):
    from ..demo import seed

    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute("SELECT pg_advisory_xact_lock(24)")  # One at a time
        found = Hospital.objects.filter(demo_space=key).first()
        if found:
            return found
        spaces = Hospital.objects.exclude(demo_space=None).order_by("-demo_used_at")
        old = {h.id: h for h in spaces.filter(demo_used_at__lt=timezone.now() - LIFE)[:5]}
        old |= {h.id: h for h in spaces[MOST - 1:MOST + 4]}
        for h in old.values():
            remove(h)
        return seed(key)


def remove(space):
    Appointment.objects.filter(hospital=space).delete()
    Doctor.objects.filter(hospital=space).delete()
    space.delete()


def username(name, space):
    """Usernames are unique on the server, so each clinic's accounts carry its number."""
    return f"{name}~{space.pk}" if settings.PUBLIC_DEMO else name


def plain(name):
    return name.split("~")[0]
