import hashlib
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
from ..models import AccessToken, DelayEvent, DemoClock, Doctor, Patient, QueueEntry, User
from ..people import phone_key
from ..services import booking, demo_space
from ..services.errors import RuleError
from . import auth, present, views_google


MOST_TRIES = 10


class Health(APIView):
    """For the hosting service: the app, the database and Redis all answer."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        if not settings.DATABASE_URL:  # Asking a hosted database this often would never let it sleep.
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
        data = {"demo": settings.DEMO_MODE, "public": settings.PUBLIC_DEMO, "live": settings.LIVE_CLINIC,
                "google": views_google.ready(), "now": clock.now()}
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
        if name.strip("+").replace(" ", "").isdigit():  # A phone number, however it is written
            name = phone_key(name)
        # Guessing one account's password is slow, wherever the tries come from.
        tries = f"tries:{hashlib.sha256(name.lower().encode()).hexdigest()}"
        if cache.get(tries, 0) >= MOST_TRIES:
            raise RuleError("throttled", 429)
        user = authenticate(username=name, password=data.validated_data["password"])
        if not user:
            cache.add(tries, 0, 15 * 60)
            cache.incr(tries)
            raise RuleError("wrong_sign_in", 400)
        cache.delete(tries)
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
        phone = phone_key(d["phone"])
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


class Website(APIView):
    """Open to people who have not signed in, so nothing here may name or describe a patient."""

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "website"

    def hospital(self):
        person = self.request.user
        return person.hospital if person.is_authenticated else demo_space.hospital(self.request)

    def day(self, default=""):
        try:
            return serializers.DateField().to_internal_value(self.request.query_params.get("date", default))
        except serializers.ValidationError:
            raise RuleError("invalid", 400) from None


class Doctors(Website):
    """Every doctor with the board's numbers (tokens only) and the first free times of one day."""

    def get(self, request):
        doctors = Doctor.objects.filter(hospital=self.hospital()).select_related("department").order_by("id")
        today = clock.today()
        date = self.day(today.isoformat())
        entries = QueueEntry.objects.filter(doctor__in=doctors, date=today)
        waiting = Counter(entries.filter(state="waiting").values_list("doctor", flat=True))
        seeing = dict(entries.filter(state__in=["called", "in_room"]).values_list("doctor", "appointment__token"))
        late = dict(
            DelayEvent.objects.filter(doctor__in=doctors, date=today, cleared_at=None).values_list("doctor", "minutes")
        )
        return Response([
            {
                **present.doctor(d), "speaks": d.speaks, "weekdays": d.weekdays, "sessions": d.sessions,
                "today": self.today(d), "consult_minutes": d.consult_minutes,
                "waiting": waiting[d.id], "seeing": seeing.get(d.id), "delay_minutes": late.get(d.id),
                "free": [present.hm(s) for s in booking.open_slots(d, date)[:4]], "next_free": self.next_free(d, today),
            }
            for d in doctors
        ])

    def today(self, doctor):
        """Whether the doctor works today, and if the day has not begun or is over."""
        now = clock.now()
        if not booking.all_slots(doctor, now.date()):
            return "off"
        time = now.strftime("%H:%M")
        if time < doctor.sessions[0][0]:
            return "later"
        return "done" if time >= doctor.sessions[-1][1] else "in"

    def next_free(self, doctor, today):
        for day in range(booking.BOOK_AHEAD_DAYS + 1):
            date = today + timedelta(days=day)
            slots = booking.open_slots(doctor, date)
            if slots:
                return {"date": date, "slot": present.hm(slots[0])}
        return None


class Slots(Website):
    def get(self, request, doctor_id):
        doctor = Doctor.objects.get(pk=doctor_id, hospital=self.hospital())
        date = self.day()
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
