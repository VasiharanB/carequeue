from datetime import timedelta

from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from clinic import clock
from clinic.demo import PASSWORD
from clinic.models import Appointment, Hospital
from clinic.services import demo_space


@override_settings(PUBLIC_DEMO=True, DEMO_MODE=True, HTTPS=False)
class PublicDemo(TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(clock.use, None)

    def visitor(self, letter):
        browser = APIClient()
        browser.cookies[demo_space.COOKIE] = letter * 32
        return browser

    def enter(self, browser, username):
        reply = browser.post("/api/auth/login", {"username": username, "password": PASSWORD}, format="json")
        self.assertEqual(reply.status_code, 200, reply.data)
        person = APIClient()
        person.credentials(HTTP_AUTHORIZATION=f"Bearer {reply.data['token']}")
        return person, reply.data["user"]

    def test_each_visitor_has_their_own_clinic_and_clock(self):
        a, b = self.visitor("a"), self.visitor("b")
        self.assertTrue(a.get("/api/config").data["public"])
        before = b.get("/api/config").data["now"]
        a.post("/api/demo", {"action": "forward"}, format="json")
        self.assertLess(b.get("/api/config").data["now"] - before, timedelta(minutes=5))
        self.assertGreater(a.get("/api/config").data["now"] - before, timedelta(minutes=9))
        self.assertEqual(Hospital.objects.count(), 2)

        desk, user = self.enter(a, "reception")
        self.assertEqual(user["username"], "reception")
        other, _ = self.enter(b, "reception")
        doctor = desk.get("/api/staff/overview").data["doctors"][0]["id"]
        desk.post(f"/api/staff/doctors/{doctor}/walk-in", {"name": "Only A sees this"}, format="json")
        self.assertIn("Only A sees this", str(desk.get(f"/api/staff/doctors/{doctor}/queue").data))
        self.assertEqual(other.get(f"/api/staff/doctors/{doctor}/queue").status_code, 404)
        theirs = other.get("/api/staff/overview").data["doctors"][0]["id"]
        self.assertNotIn("Only A sees this", str(other.get(f"/api/staff/doctors/{theirs}/queue").data))

        count = Appointment.objects.filter(hospital__demo_space="a" * 32).count()
        b.post("/api/demo", {"action": "reset"}, format="json")
        self.assertEqual(Appointment.objects.filter(hospital__demo_space="a" * 32).count(), count)
        a.post("/api/demo", {"action": "reset"}, format="json")
        self.assertNotIn("Only A sees this", str(desk.get(f"/api/staff/doctors/{doctor}/queue").data))

    def test_no_accounts_no_cookie_no_clinic(self):
        a = self.visitor("a")
        real = {"name": "Real Person", "phone": "9000000000", "password": "long-enough-1"}
        self.assertEqual(a.post("/api/auth/register", real, format="json").data["code"], "demo_only")
        for key in ("", "short", "x' OR 1=1 --" + "x" * 20):
            browser = APIClient()
            browser.cookies[demo_space.COOKIE] = key
            self.assertEqual(browser.get("/api/config").data["code"], "cookies_off")
        self.assertEqual(Hospital.objects.count(), 0)

    def test_old_clinics_are_deleted(self):
        self.visitor("a").get("/api/config")
        Hospital.objects.update(demo_used_at=timezone.now() - timedelta(days=2))
        self.visitor("b").get("/api/config")
        self.assertEqual([h.demo_space[0] for h in Hospital.objects.all()], ["b"])

    def test_a_limit_on_clinics_drops_the_oldest(self):
        with self.settings():
            most, demo_space.MOST = demo_space.MOST, 2
            self.addCleanup(setattr, demo_space, "MOST", most)
            for letter in "abc":
                self.visitor(letter).get("/api/config")
        self.assertEqual({h.demo_space[0] for h in Hospital.objects.all()}, {"b", "c"})

    def test_health(self):
        self.assertEqual(APIClient().get("/api/health").status_code, 200)
