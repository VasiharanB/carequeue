from datetime import timedelta
from unittest import mock

from django.core.cache import cache
from rest_framework.test import APIClient

from clinic import clock
from clinic.api.auth import issue
from clinic.demo import seed
from clinic.models import Appointment, Doctor, Hospital, Patient, User

real_now = clock.now


class Story:
    """The demo clinic at 9:48 AM. `self.later(minutes)` moves time on."""

    def setUp(self):
        super().setUp()
        cache.clear()
        seed()
        from clinic.models import DemoClock

        offset = timedelta(seconds=DemoClock.objects.get().offset_seconds)
        self.start = real_now() + offset
        self.moment = self.start
        patcher = mock.patch("clinic.clock.now", side_effect=lambda: self.moment)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.doctor = Doctor.objects.get(name="Dr. Arun Kumar")
        self.other = Doctor.objects.get(name="Dr. Nila Raman")
        self.visit = Appointment.objects.get(doctor=self.doctor, token=15)
        self.patient = self.sign_in("patient")
        self.desk = self.sign_in("reception")
        self.doc = self.sign_in("doctor.a")
        self.admin = self.sign_in("admin")

    def later(self, minutes):
        self.moment += timedelta(minutes=minutes)

    def sign_in(self, username):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {issue(User.objects.get(username=username))}")
        return client

    def new_patient(self, username="other"):
        hospital = Hospital.objects.first()
        user = User.objects.create_user(
            username=username, password="x", hospital=hospital, role="patient", display_name=username
        )
        Patient.objects.create(hospital=hospital, user=user, name=username)
        return self.sign_in(username)

    # Short names for the calls the tests repeat
    def my(self, path="", body=None, client=None):
        url = f"/api/my/visits/{self.visit.id}{path}"
        client = client or self.patient
        return client.get(url) if body is None else client.post(url, body, format="json")

    def check_in(self):
        return self.my("/check-in", {"code": "care24"})

    def staff(self, path, body=None, client=None):
        return (client or self.desk).post(f"/api/staff/{path}", body or {}, format="json")

    def queue(self, client=None):
        return (client or self.desk).get(f"/api/staff/doctors/{self.doctor.id}/queue").data

    def row(self, token):
        return next(r for r in self.queue()["rows"] if r["token"] == token)

    def waiting(self):
        return [r["token"] for r in self.queue()["rows"] if r["state"] == "waiting"]

    def delay(self, minutes=40):
        return self.staff(
            f"doctors/{self.doctor.id}/delay",
            {"minutes": minutes, "reason": "called_away", "message_en": "Late", "message_ta": "தாமதம்", "approved": True},
        )

    def ask_move(self, slot="11:30", client=None):
        return self.my("/move", {"date": str(self.visit.date), "slot": slot}, client)
