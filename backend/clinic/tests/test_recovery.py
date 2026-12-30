from django.test import TestCase

from clinic.models import AuditLog

from .base import Story


class Recovery(Story, TestCase):
    def options(self):
        return {o["kind"]: o for o in self.my("/recovery").data}

    def test_no_clash_before_the_delay(self):
        self.check_in()
        self.assertEqual(self.my().data["conflicts"], [])

    def test_delay_shows_the_clash_with_the_test(self):
        self.check_in()
        self.delay()
        found = self.my().data["conflicts"]
        self.assertEqual([(c["kind"], c["time"]) for c in found], [("commitment", "11:00")])

    def test_options_are_real_and_unranked(self):
        self.check_in()
        self.delay()
        options = self.options()
        self.assertEqual(list(options), ["stay", "wait_elsewhere", "later_slot", "ask_reception"])
        fits = [s["slot"] for s in options["later_slot"]["slots"] if s["same_day"] and not s["conflicts"]]
        self.assertEqual(fits, ["11:20", "11:30"])
        self.assertNotIn("recommended", str(options))

    def test_looking_at_options_changes_nothing(self):
        self.check_in()
        self.delay()
        entries = AuditLog.objects.count()
        self.options()
        self.assertEqual(AuditLog.objects.count(), entries)
        self.assertEqual(self.my().data["slot"], "10:00")

    def test_wait_elsewhere_follows_the_clinic_rule(self):
        self.check_in()
        self.delay()
        self.visit.hospital.allow_wait_elsewhere = False
        self.visit.hospital.save()
        self.assertNotIn("wait_elsewhere", self.options())
        self.assertEqual(self.my("/waiting", {"stepped_out": True}).data["code"], "must_wait_inside")

    def test_leaving_time_can_clash(self):
        self.check_in()
        for time, level in (("10:00", "likely"), ("10:30", "possible")):
            body = {"leave_by": time, "transport_at": None, "caregiver_until": None, "commitments": []}
            reply = self.patient.put(f"/api/my/visits/{self.visit.id}/time-budget", body, format="json")
            self.assertEqual([(c["kind"], c["level"]) for c in reply.data["conflicts"]], [("leave_by", level)])

    def test_patient_cannot_edit_clinic_commitments_or_order(self):
        body = {
            "leave_by": None, "transport_at": None, "caregiver_until": None,
            "commitments": [{"label": "Scan", "time": "12:30", "minutes": 20, "order_rule": "any_order"}],
        }
        reply = self.patient.put(f"/api/my/visits/{self.visit.id}/time-budget", body, format="json")
        self.assertEqual(
            [(c["label"], c["order_rule"]) for c in reply.data["commitments"]],
            [("Blood test", "any_order"), ("Scan", "unknown")],
        )

    def test_help_request_opens_once_and_closes(self):
        self.my("/help", {"topic": "coordinate"})
        self.my("/help", {"topic": "coordinate"})
        helps = self.desk.get("/api/staff/requests").data["helps"]
        self.assertEqual(len(helps), 1)
        self.staff(f"helps/{helps[0]['id']}/resolve")
        self.assertIsNone(self.my().data["help"])


class TestFirst(Story, TestCase):
    """The blood test can move only when lab, doctor and patient all agree."""

    def setUp(self):
        super().setUp()
        self.check_in()
        self.delay()
        self.my("/help", {"topic": "coordinate"})
        self.help = self.my().data["help"]["id"]
        self.test = self.my().data["commitments"][0]["id"]

    def ask(self):
        return self.staff(f"helps/{self.help}/ask-doctor", {"commitment": self.test, "new_time": "10:10"})

    def test_all_three_agree(self):
        self.ask()
        self.assertEqual(self.my("/help/answer", {"agreed": True}).data["code"], "request_closed")
        self.staff(f"helps/{self.help}/answer", {"agreed": True}, self.doc)
        self.assertEqual(self.my().data["commitments"][0]["time"], "11:00")
        after = self.my("/help/answer", {"agreed": True}).data
        self.assertEqual((after["commitments"][0]["time"], after["conflicts"]), ("10:10", []))

    def test_reception_cannot_answer_for_the_doctor(self):
        self.ask()
        self.assertEqual(self.staff(f"helps/{self.help}/answer", {"agreed": True}).status_code, 403)

    def test_doctor_says_no(self):
        self.ask()
        self.staff(f"helps/{self.help}/answer", {"agreed": False}, self.doc)
        after = self.my().data
        self.assertEqual((after["help"], after["commitments"][0]["time"]), (None, "11:00"))

    def test_a_test_that_must_follow_is_refused(self):
        self.visit.commitments.update(order_rule="after_consult")
        self.assertEqual(self.ask().data["code"], "must_follow_consult")
