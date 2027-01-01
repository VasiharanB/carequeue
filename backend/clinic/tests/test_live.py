from datetime import datetime, timedelta
from unittest import mock

from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from clinic import clock
from clinic.demo import seed
from clinic.models import AiUsage, Appointment, Doctor, Hospital, Patient, QueueEntry, User
from clinic.people import phone_key, setup
from clinic.services import live
from clinic.services.ai import provider

# Made-up numbers and passwords, for these tests only
PRIVATE = {
    "LIVE_CLINIC": True, "DEMO_MODE": False, "DOCTOR_PHONES": ["9000000001", "90000 00002", "+919000000003"],
    "FIRST_PATIENT": "Test Patient, +91 90000 00004", "STAFF_PASSWORD": "staff-pass-1", "PATIENT_PASSWORD": "patient-pass-1",
}
FRIDAY = (2027, 1, 1)


@override_settings(**PRIVATE)
class LiveClinic(TestCase):
    def setUp(self):
        cache.clear()
        self.moment = timezone.make_aware(datetime(*FRIDAY, 8, 30))
        patcher = mock.patch("clinic.clock.now", side_effect=lambda: self.moment)
        patcher.start()
        self.addCleanup(patcher.stop)
        setup()
        self.doctor = Doctor.objects.get(user__username="vasiharan")

    def at(self, hour, minute=0):
        self.moment = timezone.make_aware(datetime(*FRIDAY, hour, minute))
        live.tick()

    def enter(self, username, password):
        reply = APIClient().post("/api/auth/login", {"username": username, "password": password}, format="json")
        self.assertEqual(reply.status_code, 200, reply.data)
        person = APIClient()
        person.credentials(HTTP_AUTHORIZATION=f"Bearer {reply.data['token']}")
        return person

    def states(self, doctor=None):
        return list(QueueEntry.objects.filter(doctor=doctor or self.doctor).values_list("state", flat=True))

    def test_three_doctors_with_their_own_hours(self):
        doctors = APIClient().get("/api/doctors").data
        self.assertEqual([d["name"] for d in doctors], ["Dr. Vasiharan B", "Dr. Mohammed Shameem S", "Dr. Sivaram S"])
        self.assertEqual([d["today"] for d in doctors], ["later", "later", "in"])
        saturday = APIClient().get("/api/doctors?date=2027-01-02").data
        self.assertEqual([bool(d["free"]) for d in saturday], [True, False, True])
        self.moment = timezone.make_aware(datetime(2027, 1, 2, 9, 0))
        self.assertEqual(APIClient().get("/api/doctors").data[1]["today"], "off")

    def test_numbers_and_names_are_only_for_signed_in_staff(self):
        self.at(11)
        names = set(Patient.objects.values_list("name", flat=True))
        secret = [n for n in ("9000000001", "9000000002", "9000000003", "9000000004")]
        for path in ("config", "doctors", f"doctors/{self.doctor.id}/slots?date=2027-01-01"):
            text = str(APIClient().get(f"/api/{path}").data)
            self.assertFalse([x for x in [*secret, *names] if x in text], path)
        patient = self.enter("9000000004", "patient-pass-1")
        visit = patient.get("/api/my/visits").data[0]
        seen = str([patient.get("/api/doctors").data, patient.get(f"/api/my/visits/{visit['id']}").data])
        self.assertFalse([x for x in secret if x in seen])
        self.assertEqual(patient.get("/api/staff/overview").status_code, 403)
        desk = self.enter("reception", "staff-pass-1")
        self.assertEqual([d["phone"] for d in desk.get("/api/staff/overview").data["doctors"]], secret[:3])
        self.assertIn("9000000004", str(desk.get(f"/api/staff/doctors/{self.doctor.id}/queue").data["expected"]))

    def test_first_patient_has_one_visit_and_setup_keeps_it(self):
        mine = Appointment.objects.get(patient__phone="9000000004")
        self.assertEqual(mine.doctor, self.doctor)
        self.assertGreaterEqual(clock.at(mine.date, mine.slot), self.moment + timedelta(hours=1))
        before = list(Appointment.objects.order_by("id").values_list("id", "token"))
        with override_settings(STAFF_PASSWORD="another-pass-2"):
            setup()
            self.enter("reception", "another-pass-2")
        self.assertEqual(before, list(Appointment.objects.order_by("id").values_list("id", "token")))
        self.assertEqual(APIClient().post("/api/auth/login", {"username": "reception", "password": "staff-pass-1"},
                                          format="json").status_code, 400)

    @override_settings(STAFF_PASSWORD="", PATIENT_PASSWORD="short", FIRST_PATIENT="", DOCTOR_PHONES=[""])
    def test_without_private_settings_the_website_opens_and_staff_accounts_stay_closed(self):
        setup()
        self.assertEqual(APIClient().get("/api/doctors").status_code, 200)
        for password in ("", "staff-pass-1", "None"):
            self.assertEqual(APIClient().post("/api/auth/login", {"username": "admin", "password": password},
                                              format="json").status_code, 400)

    def test_setup_removes_the_practice_clinic(self):
        with override_settings(LIVE_CLINIC=False, DEMO_MODE=True):
            seed()
        setup()
        self.assertFalse(User.objects.filter(username__in=["doctor.a", "patient"]).exists())
        self.assertFalse(Doctor.objects.filter(name="Dr. Arun Kumar").exists())
        self.assertEqual(Doctor.objects.count(), 3)

    def test_the_day_moves_by_itself_until_staff_begin(self):
        self.at(10, 30)
        early = self.states()
        self.assertIn("done", early)
        self.assertLessEqual(early.count("in_room"), 1)
        self.at(11, 30)
        self.assertGreater(self.states().count("done"), early.count("done"))
        for e in QueueEntry.objects.filter(state="done").order_by("started_at"):
            self.assertLess(e.checked_in_at, e.started_at)
            self.assertLess(e.started_at, e.ended_at)
        # From the first thing staff do, only staff call and finish.
        desk = self.enter("reception", "staff-pass-1")
        desk.post(f"/api/staff/doctors/{self.doctor.id}/walk-in", {"name": "Walk In"}, format="json")
        done = self.states().count("done")
        self.at(12, 45)
        self.assertEqual(self.states().count("done"), done)
        self.assertIn("waiting", self.states())

    def test_a_person_with_an_account_waits_for_staff(self):
        other = Appointment.objects.filter(patient__assumed=True, date=self.moment.date(), doctor=self.doctor)
        other.delete()
        mine = Appointment.objects.get(patient__phone="9000000004")
        self.moment = clock.at(mine.date, mine.slot) - timedelta(minutes=5)
        patient = self.enter("9000000004", "patient-pass-1")
        code = Hospital.objects.get().checkin_code
        self.assertEqual(patient.post(f"/api/my/visits/{mine.id}/check-in", {"code": code}, format="json").status_code, 200)
        self.moment += timedelta(minutes=30)
        live.tick()
        self.assertEqual(QueueEntry.objects.get(appointment=mine).state, "waiting")
        desk = self.enter("reception", "staff-pass-1")
        desk.post(f"/api/staff/doctors/{self.doctor.id}/call-next")
        self.assertEqual(QueueEntry.objects.get(appointment=mine).state, "called")

    def test_a_new_day_is_filled_and_the_old_one_closed(self):
        mine = Appointment.objects.get(patient__phone="9000000004")
        self.moment = timezone.make_aware(datetime(2027, 1, 4, 9, 30))
        live.tick()
        mine.refresh_from_db()
        self.assertEqual(mine.status, "cancelled")
        self.assertFalse(Appointment.objects.filter(date__lt=self.moment.date(), status__in=["booked", "checked_in"]).exists())
        self.assertTrue(Appointment.objects.filter(date__gt=self.moment.date() + timedelta(days=13)).exists())

    def test_an_account_holds_three_visits_at_most(self):
        reply = APIClient().post("/api/auth/register", {"name": "New", "phone": "+91 90000 00009", "password": "long-enough-9"},
                                 format="json")
        self.assertEqual(reply.status_code, 201, reply.data)
        person = self.enter("090000 00009", "long-enough-9")
        codes = []
        for day in ("2027-01-02", "2027-01-04", "2027-01-05", "2027-01-06"):
            slot = APIClient().get(f"/api/doctors?date={day}").data[0]["free"][0]
            r = person.post("/api/my/visits", {"doctor": self.doctor.id, "date": day, "slot": slot}, format="json")
            codes.append(r.data.get("code", r.status_code))
        self.assertEqual(codes, [201, 201, 201, "too_many_visits"])

    def test_guessing_a_password_is_stopped(self):
        guess = lambda p: APIClient().post("/api/auth/login", {"username": "admin", "password": p}, format="json")  # noqa: E731
        self.assertEqual([guess("wrong").status_code for _ in range(11)], [400] * 10 + [429])
        self.assertEqual(guess("staff-pass-1").status_code, 429)
        self.enter("reception", "staff-pass-1")

    @override_settings(AI_ENABLED=True, GEMINI_API_KEY="test", AI_REQUESTS_PER_DAY=2)
    def test_gemini_works_in_the_live_clinic_up_to_the_daily_limit(self):
        from pydantic import BaseModel

        class Empty(BaseModel):
            pass

        task = provider.Task("t", "", Empty, 1)
        with mock.patch.object(provider, "make", return_value=mock.Mock(generate=lambda *a: "{}")) as made:
            provider.ask(task, {})
            provider.ask(task, {})
            with self.assertRaisesMessage(provider.Unavailable, "quota"):
                provider.ask(task, {})
        self.assertEqual(made.call_count, 2)
        self.assertEqual(AiUsage.objects.get().calls, 2)

    def test_setup_status_tells_admins_what_is_missing_without_values(self):
        data = self.enter("admin", "staff-pass-1").get("/api/staff/status").data
        self.assertEqual((data["phones"], data["ai"], data["database"]), (3, "ai_disabled", False))
        self.assertNotIn("9000000001", str(data))
        self.assertEqual(self.enter("reception", "staff-pass-1").get("/api/staff/status").status_code, 403)

    def test_phone_numbers_are_written_one_way(self):
        for text in ("9000000001", "+91 90000 00001", "090000 00001", "90000-00001"):
            self.assertEqual(phone_key(text), "9000000001")
