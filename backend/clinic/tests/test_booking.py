import threading

from django.db import connection
from django.test import TestCase, TransactionTestCase, override_settings

from clinic.models import Appointment, Patient, QueueEntry, RescheduleRequest, User
from clinic.services import booking
from clinic.services.errors import RuleError

from .base import Story


class Booking(Story, TestCase):
    def book(self, client, slot):
        body = {"doctor": self.doctor.id, "date": str(self.visit.date), "slot": slot}
        return client.post("/api/my/visits", body, format="json")

    def test_book_a_free_slot(self):
        reply = self.book(self.new_patient(), "11:30")
        self.assertEqual(reply.status_code, 201)
        self.assertEqual(reply.data["token"], 19)

    def test_taken_slot_is_refused(self):
        reply = self.book(self.new_patient(), "10:10")
        self.assertEqual((reply.status_code, reply.data["code"]), (409, "slot_taken"))

    def test_past_and_off_grid_slots_are_refused(self):
        client = self.new_patient()
        for slot in ("09:10", "11:33", "13:30"):
            self.assertEqual(self.book(client, slot).data["code"], "slot_taken", slot)

    def test_cancel_frees_the_slot(self):
        self.assertEqual(self.my("/cancel", {}).data["status"], "cancelled")
        self.assertEqual(self.book(self.new_patient(), "10:00").status_code, 201)


class Moving(Story, TestCase):
    def test_original_stays_until_reception_confirms(self):
        self.check_in()
        self.delay()
        reply = self.ask_move()
        self.assertEqual((reply.data["slot"], reply.data["state"]), ("10:00", "waiting"))
        self.assertIn(15, self.waiting())
        self.assertEqual(reply.data["move"]["status"], "waiting_staff")

        self.staff(f"moves/{reply.data['move']['id']}/decide", {"decision": "confirmed"})
        after = self.my().data
        self.assertEqual((after["slot"], after["status"], after["token"]), ("11:30", "booked", 15))
        self.assertNotIn(15, self.waiting())
        self.assertIn("10:00", [s.strftime("%H:%M") for s in booking.free_slots(self.doctor, self.visit.date)])

    def test_declined_keeps_the_original(self):
        self.check_in()
        move = self.ask_move().data["move"]["id"]
        self.staff(f"moves/{move}/decide", {"decision": "declined"})
        after = self.my().data
        self.assertEqual((after["slot"], after["state"]), ("10:00", "waiting"))

    def test_requested_slot_is_held(self):
        self.ask_move()
        other = self.new_patient()
        body = {"doctor": self.doctor.id, "date": str(self.visit.date), "slot": "11:30"}
        self.assertEqual(other.post("/api/my/visits", body, format="json").data["code"], "slot_taken")
        self.my("/move/answer", {"decision": "withdrawn"})
        self.assertEqual(other.post("/api/my/visits", body, format="json").status_code, 201)

    def test_patient_cannot_confirm_their_own_request(self):
        self.ask_move()
        self.assertEqual(self.my("/move/answer", {"decision": "confirmed"}).data["code"], "request_closed")
        self.assertEqual(self.my().data["slot"], "10:00")

    def test_clinic_offer_needs_the_patient(self):
        url = f"doctors/{self.doctor.id}/visits/{self.visit.id}/offer"
        self.staff(url, {"date": str(self.visit.date), "slot": "11:30"})
        offer = self.my().data["move"]
        self.assertEqual(offer["status"], "waiting_patient")
        refused = self.staff(f"moves/{offer['id']}/decide", {"decision": "confirmed"})
        self.assertEqual(refused.data["code"], "request_closed")
        self.assertEqual(self.my().data["slot"], "10:00")
        self.assertEqual(self.my("/move/answer", {"decision": "confirmed"}).data["slot"], "11:30")

    def test_request_that_waited_too_long_is_not_confirmed(self):
        move = self.ask_move().data["move"]["id"]
        self.later(120)
        reply = self.staff(f"moves/{move}/decide", {"decision": "confirmed"})
        self.assertEqual(reply.data["code"], "slot_taken")
        self.assertEqual(self.my().data["slot"], "10:00")

    def test_being_called_releases_the_held_slot(self):
        self.visit.slot = "08:55"
        self.visit.save()
        self.check_in()
        self.ask_move()
        QueueEntry.objects.filter(appointment=self.visit).update(rank=1)
        self.staff(f"entries/{self.row(11)['id']}/finish")
        self.staff(f"doctors/{self.doctor.id}/call-next")
        self.assertEqual(self.my().data["state"], "called")
        self.assertEqual(self.my().data["move"]["status"], "withdrawn")


@override_settings(DEMO_MODE=False)
class SameMoment(Story, TransactionTestCase):
    def test_only_one_of_many_gets_the_slot(self):
        people = []
        for n in range(6):
            self.new_patient(f"racer{n}")
            people.append(Patient.objects.get(user__username=f"racer{n}"))
        results, gate = [], threading.Barrier(6)

        def attempt(patient):
            try:
                gate.wait()
                booking.book(patient, self.doctor.id, self.visit.date, booking.datetime.strptime("11:30", "%H:%M").time(), patient.user)
                results.append("booked")
            except RuleError as error:
                results.append(error.code)
            finally:
                connection.close()

        threads = [threading.Thread(target=attempt, args=(p,)) for p in people]
        [t.start() for t in threads]
        [t.join() for t in threads]
        self.assertEqual(sorted(results), ["booked"] + ["slot_taken"] * 5)
        self.assertEqual(Appointment.objects.filter(doctor=self.doctor, slot="11:30").count(), 1)
