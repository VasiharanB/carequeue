from datetime import timedelta

from django.utils import timezone
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import BasePermission

from .. import clock
from ..models import AccessToken

TOKEN_LIFE = timedelta(hours=12)


def user_for_key(key):
    token = (
        AccessToken.objects.select_related("user__hospital")
        .filter(key_hash=AccessToken.hash(key), expires_at__gt=timezone.now(), user__is_active=True)
        .first()
    )
    if not token:
        return None
    clock.use(token.user.hospital)
    return token.user


def issue(user):
    AccessToken.objects.filter(user=user, expires_at__lte=timezone.now()).delete()
    return AccessToken.issue(user, timezone.now() + TOKEN_LIFE)


class BearerAuthentication(BaseAuthentication):
    def authenticate(self, request):
        parts = get_authorization_header(request).decode("latin-1").split()
        if len(parts) != 2 or parts[0].lower() != "bearer":
            return None
        user = user_for_key(parts[1])
        if not user:
            raise AuthenticationFailed("signed_out")
        return user, parts[1]

    def authenticate_header(self, request):
        return "Bearer"


class HasRole(BasePermission):
    roles = ()

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.role in self.roles)


class IsPatient(HasRole):
    roles = ("patient",)


class IsStaff(HasRole):
    roles = ("admin", "doctor", "reception")


class IsReception(HasRole):
    roles = ("reception",)


class RunsQueue(HasRole):
    roles = ("doctor", "reception")


class IsAdmin(HasRole):
    roles = ("admin",)
