"""Signing in with Google, and alerts between patients and staff."""

import hashlib
import json
from unittest import mock
from urllib.parse import parse_qs, urlparse

from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from config.settings import google_address
from clinic.api import views_google
from clinic.models import Patient, User

from .base import Story

ON = {"LIVE_CLINIC": True, "GOOGLE_CLIENT_ID": "our-id", "GOOGLE_CLIENT_SECRET": "x",
      "STAFF_GOOGLE": {"doc@example.com": "doctor.a", "odd@example.com": "patient"}}
VERIFIER = "only-this-page-knows"
CHALLENGE = hashlib.sha256(VERIFIER.encode()).hexdigest()


@override_settings(**ON)
class Google(Story, TestCase):
    def come_back(self, email="new@example.com", verified=True, sub="77", **start):
        page = APIClient()
        sent = page.get("/api/auth/google/start", {"challenge": CHALLENGE, **start})
        self.assertEqual(sent.status_code, 302)
        query = parse_qs(urlparse(sent["Location"]).query)
        self.assertEqual(query["redirect_uri"], ["http://testserver/api/auth/google/done"])
        who = {"sub": sub, "email": email, "email_verified": verified, "name": "New Person"}
        with mock.patch.object(views_google, "ask_google", return_value=who):
            back = page.get("/api/auth/google/done", {"state": query["state"][0], "code": "from-google"})
        address, _, result = back["Location"].partition("#")
        return address, {k: v[0] for k, v in parse_qs(result).items()}

    def finish(self, code, verifier=VERIFIER):
        return APIClient().post("/api/auth/google", {"code": code, "verifier": verifier}, format="json")

    def test_patient_gets_one_account_and_one_use_of_the_code(self):
        address, result = self.come_back()
        self.assertEqual(address, "/signin")
        reply = self.finish(result["code"])
        self.assertEqual(reply.data["user"]["role"], "patient")
        self.assertEqual(self.finish(result["code"]).status_code, 400)
        self.assertEqual(self.finish(self.come_back()[1]["code"]).data["user"]["id"], reply.data["user"]["id"])
        self.assertEqual(Patient.objects.filter(user__google_id="77").count(), 1)
        self.assertNotIn("new@example.com", str(list(User.objects.filter(google_id="77").values())))

    def test_another_page_cannot_use_the_code(self):
        code = self.come_back()[1]["code"]
        self.assertEqual(self.finish(code, "something else").status_code, 400)
        self.assertEqual(self.finish(code).status_code, 400)

    def test_only_listed_and_verified_addresses_open_staff_accounts(self):
        _, result = self.come_back("DOC@example.com", staff="true")
        self.assertEqual(self.finish(result["code"]).data["user"]["role"], "doctor")
        refused = {"error": "google_not_staff", "address": "new@example.com"}
        self.assertEqual(self.come_back(staff="true")[1], refused)
        refused["address"] = "doc@example.com"
        self.assertEqual(self.come_back("doc@example.com", verified=False, staff="true")[1], refused)
        self.assertNotIn("code", self.come_back("odd@example.com", staff="true")[1])

    def test_gmail_dots_do_not_matter(self):
        with override_settings(STAFF_GOOGLE={google_address("doc.one@gmail.com"): "doctor.a"}):
            self.assertIn("code", self.come_back("d.ocone@Gmail.com", staff="true")[1])
        self.assertNotEqual(google_address("a.b@example.com"), google_address("ab@example.com"))

    def test_the_app_gets_its_own_link_and_bad_returns_are_refused(self):
        self.assertEqual(self.come_back(app="true")[0], views_google.APP_LINK)
        bad = APIClient().get("/api/auth/google/done", {"state": "made-up", "code": "x"})
        self.assertEqual(bad["Location"], "/signin#error=google_failed")

    def test_off_without_settings(self):
        self.assertTrue(APIClient().get("/api/config").data["google"])
        with override_settings(GOOGLE_CLIENT_SECRET=""):
            self.assertFalse(APIClient().get("/api/config").data["google"])
            self.assertEqual(APIClient().get("/api/auth/google/start", {"challenge": CHALLENGE}).status_code, 404)

    def test_reading_googles_answer(self):
        import base64, io

        def answer(**changes):
            who = {"aud": "our-id", "iss": "https://accounts.google.com", "sub": "1", **changes}
            middle = base64.urlsafe_b64encode(json.dumps(who).encode()).decode().rstrip("=")
            return io.BytesIO(json.dumps({"id_token": f"a.{middle}.b"}).encode())

        with mock.patch.object(views_google, "urlopen", side_effect=lambda *a, **k: answer()):
            self.assertEqual(views_google.ask_google("c", "r")["sub"], "1")
        with mock.patch.object(views_google, "urlopen", side_effect=lambda *a, **k: answer(aud="someone-else")):
            self.assertRaises(ValueError, views_google.ask_google, "c", "r")


class Alerts(Story, TestCase):
    def kinds(self, client):
        return [a["kind"] for a in client.get("/api/alerts").data["items"]]

    def test_patient_news_reaches_the_right_doctor_and_the_desk(self):
        before = {name: len(self.kinds(c)) for name, c in {"doc": self.doc, "desk": self.desk}.items()}
        self.assertEqual(self.my("/late", {"minutes": 20}).status_code, 200)
        self.my("/cancel", {})
        for name, client in {"doc": self.doc, "desk": self.desk}.items():
            self.assertEqual(self.kinds(client)[:2], ["cancelled", "patient_late"])
            self.assertEqual(len(self.kinds(client)), before[name] + 2)
        newest = self.doc.get("/api/alerts").data["items"][1]
        self.assertEqual((newest["params"]["minutes"], newest["token"]), (20, 15))
        self.assertNotIn("Kavya", str(self.doc.get("/api/alerts").data))
        self.assertNotIn("patient_late", self.kinds(self.sign_in("doctor.b")))

    def test_a_delay_reaches_the_patient_and_the_doctor_it_was_set_for(self):
        self.delay()
        self.assertEqual(self.kinds(self.patient)[0], "delay")
        self.assertEqual(self.kinds(self.doc)[0], "delay_announced")
        self.assertNotIn("delay_announced", self.kinds(self.desk))  # The desk wrote it.
        self.assertEqual(self.kinds(self.new_patient()), [])

    def test_seen_moves_forward_only(self):
        self.delay()
        top = self.patient.get("/api/alerts").data["items"][0]["id"]
        self.assertEqual(self.patient.post("/api/alerts", {"seen": top}, format="json").data["seen"], top)
        self.assertEqual(self.patient.post("/api/alerts", {"seen": 0}, format="json").data["seen"], top)

    def test_late_is_for_a_booked_visit_of_your_own_and_three_times(self):
        self.assertEqual(self.my("/late", {"minutes": 20}, self.new_patient()).status_code, 404)
        self.assertEqual(self.my("/late", {"minutes": 90}).status_code, 400)
        codes = [self.my("/late", {"minutes": 10}).status_code for _ in range(4)]
        self.assertEqual(codes[:3], [200] * 3)
        self.assertEqual(self.my("/late", {"minutes": 10}).data["code"], "told_already")
        self.check_in()
        self.assertEqual(self.my("/late", {"minutes": 10}).data["code"], "visit_not_movable")
