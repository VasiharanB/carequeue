from django.test import TestCase

from clinic import clock
from clinic.models import AuditLog

from .base import Story


class Queue(Story, TestCase):
    answers = {"knew_wait": "yes", "in_time": "yes"}

    def test_a_longer_queue_does_not_ask_the_database_more(self):
        """The free host is slow, so the work per patient must stay out of the database."""
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        def cost(doctor):
            with CaptureQueriesContext(connection) as asked:
                rows = self.desk.get(f"/api/staff/doctors/{doctor.id}/queue").data["rows"]
            return len(rows), len(asked)

        (long, many), (short, few) = cost(self.doctor), cost(self.other)
        self.assertGreater(long, short + 3)
        self.assertLessEqual(many, few + 1)
        self.assertLess(many, 20)

    def test_check_in_needs_the_desk_code(self):
        self.assertEqual(self.my("/check-in", {"code": "WRONG"}).data["code"], "wrong_code")
        self.assertEqual(self.check_in().data["state"], "waiting")
        self.assertEqual(self.check_in().data["code"], "already_checked_in")

    def test_arrival_order_does_not_beat_booked_order(self):
        # Token 16 checked in first, but token 15 has the earlier slot.
        self.check_in()
        self.assertEqual(self.waiting(), [12, 13, 14, 15, 16])

    def test_very_late_arrival_joins_by_arrival_time(self):
        self.later(30)
        self.check_in()
        self.assertEqual(self.waiting(), [12, 13, 14, 16, 15])

    def test_doctors_have_separate_queues(self):
        self.check_in()
        self.staff(f"entries/{self.row(11)['id']}/finish")
        self.staff(f"doctors/{self.doctor.id}/call-next")
        rows = self.desk.get(f"/api/staff/doctors/{self.other.id}/queue").data["rows"]
        self.assertEqual([r["state"] for r in rows], ["done", "in_room", "waiting"])

    def test_one_patient_at_a_time(self):
        self.assertEqual(self.staff(f"doctors/{self.doctor.id}/call-next").data["code"], "finish_current_first")

    def test_come_back_alert_is_sent_once(self):
        self.check_in()
        self.my("/waiting", {"stepped_out": True})
        self.staff(f"entries/{self.row(11)['id']}/finish")
        self.staff(f"doctors/{self.doctor.id}/call-next")
        self.assertNotIn("come_back", [n["kind"] for n in self.my().data["notifications"]])
        self.staff(f"entries/{self.row(12)['id']}/start")
        self.staff(f"entries/{self.row(12)['id']}/finish")
        self.staff(f"doctors/{self.doctor.id}/call-next")
        self.staff(f"entries/{self.row(13)['id']}/start")
        kinds = [n["kind"] for n in self.my().data["notifications"]]
        self.assertEqual(kinds.count("come_back"), 1)

    def test_missed_patient_rejoins_behind_two(self):
        self.check_in()
        self.staff(f"entries/{self.row(11)['id']}/finish")
        self.staff(f"doctors/{self.doctor.id}/call-next")
        self.staff(f"entries/{self.row(12)['id']}/miss")
        self.staff(f"entries/{self.row(12)['id']}/rejoin")
        self.assertEqual(self.waiting(), [13, 14, 12, 15, 16])

    def test_changed_place_is_recorded_with_a_reason(self):
        self.staff(f"entries/{self.row(14)['id']}/move", {"direction": "up", "reason": "needs_support"})
        self.assertEqual(self.waiting(), [12, 14, 13, 16])
        self.assertEqual(AuditLog.objects.first().detail["reason"], "needs_support")
        self.assertEqual(self.staff(f"entries/{self.row(14)['id']}/move", {"direction": "up"}).status_code, 400)

    def test_walk_in_joins_and_has_no_app(self):
        self.staff(f"doctors/{self.doctor.id}/walk-in", {"name": "Walk in"})
        self.assertFalse(self.row(19)["has_app"])

    def test_unavailable_doctor_cannot_be_called_for(self):
        self.staff(f"entries/{self.row(11)['id']}/finish")
        self.staff(f"doctors/{self.doctor.id}/availability", {"available": False}, self.doc)
        self.assertEqual(self.staff(f"doctors/{self.doctor.id}/call-next").data["code"], "doctor_unavailable")

    def test_feedback_only_after_the_visit(self):
        self.assertEqual(self.my("/feedback", self.answers).data["code"], "visit_not_finished")
        self.visit.status = "completed"
        self.visit.save()
        self.assertEqual(self.my("/feedback", self.answers).status_code, 200)
        self.assertEqual(self.my("/feedback", self.answers).data["code"], "feedback_given")


class Priority(Story, TestCase):
    body = {"level": "priority"}

    def test_authorised_doctor_only(self):
        entry = self.row(16)["id"]
        for client in (self.desk, self.admin):
            self.assertEqual(self.staff(f"entries/{entry}/priority", self.body, client).status_code, 403)
        self.assertEqual(self.staff(f"entries/{entry}/priority", self.body, self.doc).status_code, 200)
        self.assertEqual(self.waiting(), [16, 12, 13, 14])

    def test_doctor_without_permission_is_refused(self):
        client = self.sign_in("doctor.b")
        rows = client.get(f"/api/staff/doctors/{self.other.id}/queue").data["rows"]
        reply = self.staff(f"entries/{rows[-1]['id']}/priority", self.body, client)
        self.assertEqual(reply.data["code"], "clinical_staff_only")

    def test_reception_cannot_move_someone_past_a_priority_case(self):
        self.staff(f"entries/{self.row(16)['id']}/priority", self.body, self.doc)
        reply = self.staff(f"entries/{self.row(12)['id']}/move", {"direction": "up", "reason": "clinic_error"})
        self.assertEqual(reply.data["code"], "cannot_move_further")

    def test_other_patients_learn_only_that_it_is_urgent(self):
        self.check_in()
        self.staff(f"entries/{self.row(16)['id']}/priority", self.body, self.doc)
        latest = self.my().data["notifications"][0]
        self.assertEqual((latest["kind"], latest["params"]), ("urgent_first", {}))


class Delay(Story, TestCase):
    def test_delay_reaches_the_right_patients(self):
        self.check_in()
        before = self.my().data["estimate"]["start_low"]
        self.delay()
        after = self.my().data
        self.assertGreater(after["estimate"]["start_low"], before)
        self.assertEqual(after["notifications"][0]["kind"], "delay")
        self.assertEqual(after["notifications"][0]["params"]["was_low"], before.isoformat())
        rows = self.desk.get(f"/api/staff/doctors/{self.other.id}/queue").data
        self.assertIsNone(rows["delay"])

    def test_message_needs_approval(self):
        reply = self.staff(
            f"doctors/{self.doctor.id}/delay",
            {"minutes": 20, "reason": "none", "message_en": "a", "message_ta": "b", "approved": False},
        )
        self.assertEqual(reply.data["code"], "approval_needed")

    def test_delay_runs_down_and_clears(self):
        self.check_in()
        self.delay(40)
        self.assertEqual(self.my().data["delay"]["minutes"], 40)
        self.desk.delete(f"/api/staff/doctors/{self.doctor.id}/delay")
        self.assertIsNone(self.my().data["delay"])

    def test_estimate_skips_the_lunch_break(self):
        self.check_in()
        self.delay(200)  # Runs from 9:48 to 13:08, inside the break
        start = clock.timezone.localtime(self.my().data["estimate"]["start_high"])
        self.assertGreaterEqual(start.hour, 14)


class Emergency(Story, TestCase):
    def test_emergency_leaves_the_queue_and_others_keep_their_order(self):
        self.staff(f"entries/{self.row(13)['id']}/priority", {"level": "emergency"}, self.doc)
        self.assertEqual(self.waiting(), [12, 14, 16])
