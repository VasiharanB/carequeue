"""Asking whether a test can go before the consultation.

Three people must agree, in this order: the lab, the doctor, the patient.
Until the patient says yes, no time changes.
"""

from .. import clock
from ..models import HelpRequest
from .common import audit, doctor_lock, notify, publish
from .errors import RuleError


def _open(help_id):
    found = HelpRequest.objects.select_related("appointment", "commitment").get(pk=help_id)
    if found.resolved_at:
        raise RuleError("request_closed")
    return found


def _close(found, actor):
    found.resolved_at, found.resolved_by = clock.now(), actor
    found.save()


def ask_doctor(request, commitment_id, new_time, actor):
    with doctor_lock(request.appointment.doctor_id) as doctor:
        found = _open(request.id)
        item = found.appointment.commitments.get(pk=commitment_id)
        if item.order_rule == "after_consult":
            raise RuleError("must_follow_consult")
        if clock.at(found.appointment.date, new_time) <= clock.now():
            raise RuleError("time_passed")
        found.commitment, found.new_time = item, new_time
        found.lab_agreed, found.doctor_agreed = True, None
        found.save()
        audit(actor, "test_first_asked", doctor, found.appointment.token, time=new_time.strftime("%H:%M"))
        publish(doctor)


def doctor_answer(request, agreed, actor):
    with doctor_lock(request.appointment.doctor_id) as doctor:
        found = _open(request.id)
        if not found.lab_agreed or found.doctor_agreed is not None:
            raise RuleError("request_closed")
        found.doctor_agreed = agreed
        found.save()
        audit(actor, "test_first_agreed" if agreed else "test_first_refused", doctor, found.appointment.token)
        notify(found.appointment, "test_first_offer" if agreed else "test_first_no")
        if not agreed:
            _close(found, actor)
        publish(doctor)


def patient_answer(request, agreed, actor):
    with doctor_lock(request.appointment.doctor_id) as doctor:
        found = _open(request.id)
        if agreed and not (found.lab_agreed and found.doctor_agreed and found.commitment):
            raise RuleError("request_closed")
        if agreed and clock.at(found.appointment.date, found.new_time) <= clock.now():
            raise RuleError("time_passed")
        if agreed:
            found.commitment.time = found.new_time
            found.commitment.save(update_fields=["time"])
        found.patient_agreed = agreed
        _close(found, actor)
        audit(actor, "test_first_accepted" if agreed else "help_cancelled", doctor, found.appointment.token)
        publish(doctor)


def close(request, actor):
    with doctor_lock(request.appointment.doctor_id) as doctor:
        found = _open(request.id)
        _close(found, actor)
        notify(found.appointment, "help_done")
        audit(actor, "help_done", doctor, found.appointment.token)
        publish(doctor)
