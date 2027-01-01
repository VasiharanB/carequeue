import json

from asgiref.sync import async_to_sync, sync_to_async
from channels.testing import WebsocketCommunicator
from django.test import TestCase, TransactionTestCase, override_settings
from rest_framework.test import APIClient

from clinic.api.auth import issue
from clinic.models import AuditLog, Department, Doctor, Hospital, User
from config.asgi import application

from .base import Story


class Access(Story, TestCase):
    def test_signed_out_is_refused(self):
        for url in ("/api/me", "/api/my/visits", "/api/staff/overview"):
            self.assertEqual(APIClient().get(url).status_code, 401, url)

    def test_patient_cannot_reach_another_visit(self):
        self.assertEqual(self.my(client=self.new_patient()).status_code, 404)
        self.assertEqual(self.my("/cancel", {}, self.new_patient("third")).status_code, 404)

    def test_patient_cannot_use_staff_pages(self):
        for path in ("overview", f"doctors/{self.doctor.id}/queue", "requests", "audit", "report"):
            self.assertEqual(self.patient.get(f"/api/staff/{path}").status_code, 403, path)

    def test_patient_sees_no_names(self):
        self.check_in()
        text = json.dumps(self.my().data, default=str)
        for name in ("Meena", "Joseph", "Ameena", "Ravi"):
            self.assertNotIn(name, text)

    def test_doctor_sees_only_their_own_queue(self):
        self.assertEqual(self.doc.get(f"/api/staff/doctors/{self.other.id}/queue").status_code, 404)

    def test_waiting_numbers_match_the_queue(self):
        self.assertEqual([d["waiting"] for d in self.patient.get("/api/doctors").data], [4, 1, 1, 0])
        self.check_in()
        self.assertEqual(self.patient.get("/api/doctors").data[0]["waiting"], 5)
        seen = self.desk.get("/api/staff/overview").data
        self.assertEqual((seen["longest_wait"]["token"], seen["longest_wait"]["doctor"]), (12, "Dr. Arun Kumar"))
        self.assertIsNone(seen["oldest_request"])
        self.assertEqual(self.my("/help", {"topic": "general"}).status_code, 200)
        self.assertEqual(self.desk.get("/api/staff/overview").data["oldest_request"], seen["now"])

    def test_the_public_pages_show_numbers_but_no_people(self):
        stranger = APIClient()
        doctors = stranger.get("/api/doctors").data
        self.assertEqual([d["seeing"] for d in doctors], [11, 2, 1, None])
        self.assertEqual([d["delay_minutes"] for d in doctors], [None, None, 15, None])
        self.assertEqual(doctors[0]["free"][0], doctors[0]["next_free"]["slot"])
        text = json.dumps(doctors, default=str)
        for name in ("Kavya", "Meena", "Joseph K", "Ameena", "Ravi", "Sample"):
            self.assertNotIn(name, text)
        slots = stranger.get(f"/api/doctors/{self.doctor.id}/slots?date={self.start.date()}")
        self.assertEqual(set(slots.data[0]), {"slot", "free"})
        self.assertEqual(stranger.get("/api/doctors?date=soon").status_code, 400)
        self.assertEqual(stranger.get("/api/my/visits").status_code, 401)

    def test_a_doctor_who_is_away_is_free_another_day(self):
        self.staff(f"doctors/{self.doctor.id}/availability", {"available": False}, self.doc)
        seen = APIClient().get("/api/doctors").data[0]
        self.assertEqual((seen["free"], seen["is_available"]), ([], False))
        self.assertGreater(seen["next_free"]["date"], self.start.date())

    def test_reception_cannot_open_admin_pages(self):
        for path in ("audit", "settings", "accounts"):
            self.assertEqual(self.desk.get(f"/api/staff/{path}").status_code, 403, path)

    def test_admin_watches_but_does_not_run_the_queue(self):
        self.assertEqual(self.admin.get(f"/api/staff/doctors/{self.doctor.id}/queue").status_code, 200)
        self.assertEqual(self.staff(f"doctors/{self.doctor.id}/call-next", client=self.admin).status_code, 403)

    def test_hospitals_are_separate(self):
        far = Hospital.objects.create(name="Far", checkin_code="FAR")
        User.objects.create_user(username="far", password="x", hospital=far, role="reception", display_name="Far")
        dept = Department.objects.create(hospital=far, name="x")
        Doctor.objects.create(hospital=far, department=dept, name="F", room="1", sessions=[])
        client = self.sign_in("far")
        self.assertEqual(client.get(f"/api/staff/doctors/{self.doctor.id}/queue").status_code, 404)
        self.assertEqual(len(client.get("/api/doctors").data), 1)

    def test_audit_log_has_no_patient_names(self):
        self.check_in()
        text = json.dumps(self.admin.get("/api/staff/audit").data, default=str)
        self.assertNotIn("Kavya", text)
        self.assertTrue(AuditLog.objects.filter(action="checked_in", token=15).exists())

    def test_removed_account_is_signed_out(self):
        person = User.objects.get(username="reception")
        self.admin.patch(f"/api/staff/accounts/{person.id}", {"is_active": False}, format="json")
        self.assertEqual(self.desk.get("/api/staff/overview").status_code, 401)

    def test_register_and_sign_in(self):
        body = {"name": "New", "phone": "9000000001", "password": "a-long-passphrase"}
        self.assertEqual(APIClient().post("/api/auth/register", body, format="json").status_code, 201)
        ok = APIClient().post("/api/auth/login", {"username": "9000000001", "password": body["password"]}, format="json")
        self.assertEqual(ok.data["user"]["role"], "patient")
        bad = APIClient().post("/api/auth/login", {"username": "9000000001", "password": "no"}, format="json")
        self.assertEqual(bad.data["code"], "wrong_sign_in")

    @override_settings(DEMO_MODE=False)
    def test_demo_controls_are_off_outside_demo_mode(self):
        self.assertEqual(APIClient().post("/api/demo", {"action": "reset"}, format="json").status_code, 404)


class LiveUpdates(Story, TransactionTestCase):
    def test_only_the_right_people_hear_and_no_data_is_sent(self):
        token = issue(User.objects.get(username="patient"))

        async def run():
            patient = WebsocketCommunicator(application, "/ws/updates")
            stranger = WebsocketCommunicator(application, "/ws/updates")
            await patient.connect()
            await stranger.connect()
            await patient.send_json_to({"type": "auth", "token": token})
            self.assertEqual(await patient.receive_json_from(), {"type": "ready"})
            # A queue this patient is not in stays silent.
            await sync_to_async(self.staff)(f"doctors/{self.other.id}/walk-in", {"name": "Private"})
            self.assertTrue(await patient.receive_nothing())
            await sync_to_async(self.staff)(f"doctors/{self.doctor.id}/walk-in", {"name": "Private"})
            self.assertEqual(await patient.receive_json_from(), {"type": "changed", "doctor": self.doctor.id})
            self.assertTrue(await stranger.receive_nothing())
            await patient.disconnect()
            await stranger.disconnect()

        async_to_sync(run)()

    def test_a_new_booking_follows_its_doctor_on_an_open_page(self):
        other = self.new_patient()
        token = issue(User.objects.get(username="other"))

        async def run():
            page = WebsocketCommunicator(application, "/ws/updates")
            await page.connect()
            await page.send_json_to({"type": "auth", "token": token})
            self.assertEqual(await page.receive_json_from(), {"type": "ready"})
            changed = {"type": "changed", "doctor": self.other.id}
            await sync_to_async(other.post)(
                "/api/my/visits", {"doctor": self.other.id, "date": str(self.visit.date), "slot": "11:00"}, format="json"
            )
            self.assertEqual(await page.receive_json_from(), changed)
            await sync_to_async(self.staff)(f"doctors/{self.other.id}/walk-in", {"name": "Private"})
            self.assertEqual(await page.receive_json_from(), changed)
            await page.disconnect()

        async_to_sync(run)()

    def test_wrong_token_is_closed(self):
        async def run():
            socket = WebsocketCommunicator(application, "/ws/updates")
            await socket.connect()
            await socket.send_json_to({"type": "auth", "token": "wrong"})
            self.assertEqual((await socket.receive_output())["code"], 4401)

        async_to_sync(run)()
