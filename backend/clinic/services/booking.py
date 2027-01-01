"""Booking, cancelling and rescheduling.

A move changes the same appointment row, so the old slot is released in the
same transaction that secures the new one. Neither can happen alone.
"""

from datetime import datetime, timedelta

from django.conf import settings
from django.db.models import Max

from .. import clock
from ..models import Appointment, QueueEntry, RescheduleRequest
from .common import audit, doctor_lock, notify, publish
from .errors import RuleError

BOOK_AHEAD_DAYS = 14
MOST_OPEN_VISITS = 3  # On the live link, so one account cannot fill a doctor's day


def all_slots(doctor, date):
    if date.weekday() == 6 or date.weekday() not in doctor.weekdays:  # The clinic is closed on Sunday
        return []
    slots = []
    for start, end in doctor.sessions:
        moment = datetime.combine(date, datetime.strptime(start, "%H:%M").time())
        closes = datetime.combine(date, datetime.strptime(end, "%H:%M").time())
        while moment < closes:
            slots.append(moment.time())
            moment += timedelta(minutes=doctor.slot_minutes)
    return slots


def free_slots(doctor, date):
    now = clock.now()
    if date < now.date() or date > now.date() + timedelta(days=BOOK_AHEAD_DAYS):
        return []
    taken = set(
        Appointment.objects.filter(doctor=doctor, date=date)
        .exclude(status="cancelled")
        .values_list("slot", flat=True)
    )
    taken |= set(
        RescheduleRequest.objects.filter(
            doctor=doctor, to_date=date, status__in=RescheduleRequest.OPEN
        ).values_list("to_slot", flat=True)
    )
    return [
        s for s in all_slots(doctor, date) if s not in taken and (date > now.date() or s > now.time())
    ]


def open_slots(doctor, date):
    """Free times that can be booked now. A doctor who is away takes no more bookings today."""
    return [] if date == clock.today() and not doctor.is_available else free_slots(doctor, date)


def next_token(doctor, date):
    top = Appointment.objects.filter(doctor=doctor, date=date).aggregate(top=Max("token"))["top"]
    return (top or 0) + 1


def book(patient, doctor_id, date, slot, actor):
    with doctor_lock(doctor_id) as doctor:
        if not doctor.is_available and date == clock.today():
            raise RuleError("doctor_unavailable")
        if slot not in free_slots(doctor, date):
            raise RuleError("slot_taken")
        if Appointment.objects.filter(
            patient=patient, doctor=doctor, date=date, status__in=["booked", "checked_in"]
        ).exists():
            raise RuleError("already_booked")
        if settings.LIVE_CLINIC and Appointment.objects.filter(
            patient=patient, date__gte=clock.today(), status__in=["booked", "checked_in"]
        ).count() >= MOST_OPEN_VISITS:
            raise RuleError("too_many_visits")
        visit = Appointment.objects.create(
            hospital=doctor.hospital,
            doctor=doctor,
            patient=patient,
            date=date,
            slot=slot,
            token=next_token(doctor, date),
            created_at=clock.now(),
        )
        notify(visit, "booked", date=str(date), slot=slot.strftime("%H:%M"))
        audit(actor, "booked", doctor, visit.token, slot=slot.strftime("%H:%M"), date=str(date))
        publish(doctor, patient.user_id)
        return visit


def _movable(visit):
    entry = QueueEntry.objects.filter(appointment=visit).first()
    if visit.status not in ("booked", "checked_in") or (entry and entry.state not in ("waiting", "missed")):
        raise RuleError("visit_not_movable")


def cancel(visit_id, doctor_id, actor):
    with doctor_lock(doctor_id) as doctor:
        visit = Appointment.objects.get(pk=visit_id)
        _movable(visit)
        close_requests(visit, "withdrawn", actor)
        QueueEntry.objects.filter(appointment=visit).delete()
        visit.status = "cancelled"
        visit.save(update_fields=["status"])
        audit(actor, "cancelled", doctor, visit.token)
        publish(doctor)


def request_move(visit_id, doctor_id, date, slot, actor, by_staff=False):
    """Hold a new slot and ask the other side. The original booking is untouched."""
    with doctor_lock(doctor_id) as doctor:
        visit = Appointment.objects.get(pk=visit_id)
        _movable(visit)
        if visit.reschedules.filter(status__in=RescheduleRequest.OPEN).exists():
            raise RuleError("request_already_open")
        if slot not in free_slots(doctor, date):
            raise RuleError("slot_taken")
        request = RescheduleRequest.objects.create(
            appointment=visit,
            doctor=doctor,
            from_date=visit.date,
            from_slot=visit.slot,
            to_date=date,
            to_slot=slot,
            status="waiting_patient" if by_staff else "waiting_staff",
            created_at=clock.now(),
        )
        if by_staff:
            notify(visit, "move_offered", date=str(date), slot=slot.strftime("%H:%M"))
        audit(actor, "move_offered" if by_staff else "move_requested", doctor, visit.token,
              slot=slot.strftime("%H:%M"), date=str(date))
        publish(doctor)
        return request


def decide_move(request_id, doctor_id, decision, actor, side):
    """`side` is who is answering. Each side can only answer the other's request."""
    with doctor_lock(doctor_id) as doctor:
        request = RescheduleRequest.objects.select_related("appointment").get(pk=request_id)
        visit = request.appointment
        if decision == "withdrawn":
            allowed = "waiting_staff" if side == "patient" else "waiting_patient"
        else:
            allowed = "waiting_staff" if side == "staff" else "waiting_patient"
        if request.status != allowed:
            raise RuleError("request_closed")

        if decision == "confirmed":
            _movable(visit)
            taken = Appointment.objects.filter(
                doctor=doctor, date=request.to_date, slot=request.to_slot
            ).exclude(status="cancelled").exists()
            if taken or clock.at(request.to_date, request.to_slot) <= clock.now():
                raise RuleError("slot_taken")
            # The queue place goes with the old time. The patient checks in again.
            QueueEntry.objects.filter(appointment=visit).delete()
            if request.to_date != visit.date:
                visit.token = next_token(doctor, request.to_date)
            visit.date, visit.slot, visit.status = request.to_date, request.to_slot, "booked"
            visit.save(update_fields=["date", "slot", "status", "token"])

        request.status = decision
        request.decided_at = clock.now()
        request.decided_by = actor
        request.save(update_fields=["status", "decided_at", "decided_by"])
        if side == "staff":
            notify(visit, f"move_{decision}", date=str(request.to_date),
                   slot=request.to_slot.strftime("%H:%M"))
        audit(actor, f"move_{decision}", doctor, visit.token,
              slot=request.to_slot.strftime("%H:%M"), date=str(request.to_date))
        publish(doctor)
        return visit


def close_requests(visit, status, actor):
    """Free any held slot when the visit goes ahead or is cancelled."""
    visit.reschedules.filter(status__in=RescheduleRequest.OPEN).update(
        status=status, decided_at=clock.now(), decided_by=actor
    )
