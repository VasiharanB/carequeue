from collections import Counter
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.cache import cache
from django.db import connection, transaction
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .. import clock
from ..models import AccessToken, DemoClock, Doctor, Patient, QueueEntry, User
from ..services import booking, demo_space
from ..services.errors import RuleError
from . import auth, present


class Health(APIView):
    """For the hosting service: the app, the database and Redis all answer."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
        cache.get("health")
        return Response({"ok": True})


class Config(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "demo"

    def get(self, request):
        hospital = demo_space.hospital(request)
        data = {"demo": settings.DEMO_MODE, "public": settings.PUBLIC_DEMO, "now": clock.now()}
        if hospital:
            data["hospital"] = {"name": hospital.name, "name_ta": hospital.name_ta}
            if settings.DEMO_MODE:
                data["checkin_code"] = hospital.checkin_code
        return Response(data)


class LoginInput(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(max_length=128, trim_whitespace=False)


class Login(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = "login"

    throttle_classes = [ScopedRateThrottle]

    def post(self, request):
        data = LoginInput(data=request.data)
        data.is_valid(raise_exception=True)
        name = data.validated_data["username"].strip()
        if settings.PUBLIC_DEMO:
            name = demo_space.username(name, demo_space.hospital(request))
        user = authenticate(username=name, password=data.validated_data["password"])
        if not user:
            raise RuleError("wrong_sign_in", 400)
        return Response({"token": auth.issue(user), "user": present.user(user)})


class RegisterInput(serializers.Serializer):
    name = serializers.CharField(max_length=80)
    phone = serializers.RegexField(r"^\+?[0-9 ]{10,15}$")
    password = serializers.CharField(max_length=128, trim_whitespace=False)
    language = serializers.ChoiceField(["en", "ta"], default="en")

    def validate_password(self, value):
        try:
            validate_password(value)
        except DjangoValidationError as error:
            raise serializers.ValidationError(error.messages) from error
        return value


class Register(Login):
    def post(self, request):
        if settings.PUBLIC_DEMO:
            raise RuleError("demo_only", 403)  # Nobody should type real details here.
        data = RegisterInput(data=request.data)
        data.is_valid(raise_exception=True)
        d = data.validated_data
        phone = d["phone"].replace(" ", "")
        if User.objects.filter(username=phone).exists():
            raise RuleError("phone_in_use")
        with transaction.atomic():
            hospital = demo_space.hospital(request)
            user = User.objects.create_user(
                username=phone, password=d["password"], hospital=hospital, display_name=d["name"],
                language=d["language"], role="patient",
            )
            Patient.objects.create(hospital=hospital, user=user, name=d["name"], phone=phone)
        return Response({"token": auth.issue(user), "user": present.user(user)}, status=201)


class Logout(APIView):
    def post(self, request):
        AccessToken.objects.filter(key_hash=AccessToken.hash(request.auth)).delete()
        return Response(status=204)


class MeInput(serializers.Serializer):
    language = serializers.ChoiceField(["en", "ta"])


class Me(APIView):
    def get(self, request):
        return Response(present.user(request.user))

    def patch(self, request):
        data = MeInput(data=request.data)
        data.is_valid(raise_exception=True)
        request.user.language = data.validated_data["language"]
        request.user.save(update_fields=["language"])
        return Response(present.user(request.user))


class Doctors(APIView):
    def get(self, request):
        doctors = Doctor.objects.filter(hospital=request.user.hospital).select_related("department").order_by("id")
        waiting = Counter(
            QueueEntry.objects.filter(doctor__in=doctors, date=clock.today(), state="waiting").values_list("doctor", flat=True)
        )
        return Response([{**present.doctor(d), "waiting": waiting[d.id]} for d in doctors])


class Slots(APIView):
    def get(self, request, doctor_id):
        doctor = Doctor.objects.get(pk=doctor_id, hospital=request.user.hospital)
        try:
            date = serializers.DateField().to_internal_value(request.query_params.get("date", ""))
        except serializers.ValidationError:
            raise RuleError("invalid", 400) from None
        free = set(booking.free_slots(doctor, date))
        now = clock.now()
        slots = [s for s in booking.all_slots(doctor, date) if clock.at(date, s) > now]
        return Response([{"slot": present.hm(s), "free": s in free} for s in slots])


class DemoInput(serializers.Serializer):
    action = serializers.ChoiceField(["reset", "forward"])


class Demo(APIView):
    """Presenter controls. Refused unless the server runs in demo mode."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "demo"

    def post(self, request):
        if not settings.DEMO_MODE:
            raise RuleError("not_found", 404)
        data = DemoInput(data=request.data)
        data.is_valid(raise_exception=True)
        hospital = demo_space.hospital(request)
        if data.validated_data["action"] == "reset":
            from ..demo import seed

            seed(hospital and hospital.demo_space)
        else:
            shift = DemoClock.objects.get(hospital=hospital if settings.PUBLIC_DEMO else None)
            shift.offset_seconds += int(timedelta(minutes=10).total_seconds())
            shift.save()
        from ..services.common import publish

        for doctor in Doctor.objects.all() if hospital is None else hospital.doctors.all():
            publish(doctor)
        return Response({"now": clock.now()})
