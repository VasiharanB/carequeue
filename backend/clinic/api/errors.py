from django.core.exceptions import ObjectDoesNotExist
from django.db import IntegrityError
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import exception_handler

from ..services.errors import RuleError


def handler(exc, context):
    """Every error has a `code` that the app turns into plain words."""
    if isinstance(exc, RuleError):
        return Response({"code": exc.code}, status=exc.status)
    if isinstance(exc, ObjectDoesNotExist):
        return Response({"code": "not_found"}, status=404)
    if isinstance(exc, IntegrityError):
        return Response({"code": "slot_taken"}, status=409)
    response = exception_handler(exc, context)
    if response is not None:
        code = getattr(exc, "default_code", "error")
        if isinstance(exc, ValidationError):
            response.data = {"code": "invalid", "fields": response.data}
        else:
            response.data = {"code": code}
    return response
