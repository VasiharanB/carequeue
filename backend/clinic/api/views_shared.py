from datetime import timedelta

from django.conf import settings
from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .. import clock
from ..models import AccessToken, DemoClock, Doctor, Hospital, Patient, User
from ..services import booking
from ..services.errors import RuleError
from . import auth, present


class Config(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        hospital = Hospital.objects.order_by("id").first()
        data = {"demo": settings.DEMO_MODE, "now": clock.now()}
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

    def get_throttles(self):
        from rest_framework.throttling import ScopedRateThrottle

        return [ScopedRateThrottle()]

    def post(self, request):
        data = LoginInput(data=request.data)
        data.is_valid(raise_exception=True)
        user = authenticate(username=data.validated_data["username"].strip(), password=data.validated_data["password"])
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
        data = RegisterInput(data=request.data)
        data.is_valid(raise_exception=True)
        d = data.validated_data
        phone = d["phone"].replace(" ", "")
        if User.objects.filter(username=phone).exists():
            raise RuleError("phone_in_use")
        with transaction.atomic():
            hospital = Hospital.objects.order_by("id").first()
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
        return Response([present.doctor(d) for d in doctors])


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

    def post(self, request):
        if not settings.DEMO_MODE:
            raise RuleError("not_found", 404)
        data = DemoInput(data=request.data)
        data.is_valid(raise_exception=True)
        if data.validated_data["action"] == "reset":
            from ..demo import seed

            seed()
        else:
            shift = DemoClock.objects.first()
            shift.offset_seconds += int(timedelta(minutes=10).total_seconds())
            shift.save()
        from ..services.common import publish

        for doctor in Doctor.objects.all():
            publish(doctor)
        return Response({"now": clock.now()})
