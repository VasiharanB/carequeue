"""Everything that changes a doctor's queue."""

from datetime import timedelta

from .. import clock
from ..models import Appointment, DelayEvent, Patient, QueueEntry
from . import booking, recovery
from .common import audit, doctor_lock, notify, publish
from .errors import RuleError
from .estimate import DayPlan, open_delay


def _alert_returning(doctor, date):
    """Tell people to come back when their turn is close."""
    limit = doctor.hospital.return_when_ahead
    waiting = QueueEntry.objects.filter(doctor=doctor, date=date, state="waiting").select_related("appointment")
    for ahead, entry in enumerate(waiting):
        if ahead <= limit and not entry.return_alert_sent:
            entry.return_alert_sent = True
            entry.save(update_fields=["return_alert_sent"])
            notify(entry.appointment, "come_back", ahead=ahead, room=doctor.room)


def _changed(doctor, date):
    _alert_returning(doctor, date)
    publish(doctor)


def _entry(entry_id, *states):
    entry = QueueEntry.objects.select_related("appointment").get(pk=entry_id)
    if entry.state not in states:
        raise RuleError("queue_changed")
    return entry


def check_in(visit_id, doctor_id, actor):
    with doctor_lock(doctor_id) as doctor:
        visit = Appointment.objects.get(pk=visit_id)
        now = clock.now()
        if visit.date != now.date():
            raise RuleError("not_today")
        if visit.status != "booked":
            raise RuleError("already_checked_in")
        # On time keeps the booked place. After the grace period, arrival time counts.
        # The small token part keeps ranks distinct.
        rank = clock.minutes(visit.slot) + visit.token / 1000
        if now > clock.at(visit.date, visit.slot) + timedelta(minutes=doctor.hospital.late_grace_minutes):
            rank = clock.minutes(now.time()) + visit.token / 1000
        QueueEntry.objects.create(
            appointment=visit, doctor=doctor, date=visit.date, rank=rank, checked_in_at=now
        )
        visit.status = "checked_in"
        visit.save(update_fields=["status"])
        audit(actor, "checked_in", doctor, visit.token)
        _changed(doctor, visit.date)


def add_walk_in(doctor_id, name, phone, actor):
    with doctor_lock(doctor_id) as doctor:
        now = clock.now()
        if not doctor.is_available:
            raise RuleError("doctor_unavailable")
        slot = now.replace(second=0, microsecond=0)
        used = set(
            Appointment.objects.filter(doctor=doctor, date=now.date())
            .exclude(status="cancelled").values_list("slot", flat=True)
        ) | set(booking.all_slots(doctor, now.date()))
        while slot.time() in used:
            slot += timedelta(minutes=1)
        visit = Appointment.objects.create(
            hospital=doctor.hospital, doctor=doctor, date=now.date(), slot=slot.time(),
            patient=Patient.objects.create(hospital=doctor.hospital, name=name, phone=phone),
            token=booking.next_token(doctor, now.date()), status="checked_in", walk_in=True, created_at=now,
        )
        QueueEntry.objects.create(
            appointment=visit, doctor=doctor, date=visit.date,
            rank=clock.minutes(slot.time()) + visit.token / 1000, checked_in_at=now,
        )
        audit(actor, "walk_in_added", doctor, visit.token)
        _changed(doctor, visit.date)
        return visit


def call_next(doctor_id, actor):
    with doctor_lock(doctor_id) as doctor:
        date = clock.today()
        if not doctor.is_available:
            raise RuleError("doctor_unavailable")
        queue = QueueEntry.objects.filter(doctor=doctor, date=date).select_related("appointment")
        if queue.filter(state__in=["called", "in_room"]).exists():
            raise RuleError("finish_current_first")
        entry = queue.filter(state="waiting").first()
        if not entry:
            raise RuleError("queue_empty")
        entry.state, entry.called_at = "called", clock.now()
        entry.save(update_fields=["state", "called_at"])
        booking.close_requests(entry.appointment, "withdrawn", actor)
        notify(entry.appointment, "called", room=doctor.room)
        audit(actor, "called", doctor, entry.appointment.token)
        _changed(doctor, date)
        return entry


def start(entry_id, doctor_id, actor):
    with doctor_lock(doctor_id) as doctor:
        entry = _entry(entry_id, "called")
        entry.state, entry.started_at, entry.stepped_out = "in_room", clock.now(), False
        entry.save(update_fields=["state", "started_at", "stepped_out"])
        audit(actor, "visit_started", doctor, entry.appointment.token)
        _changed(doctor, entry.date)


def finish(entry_id, doctor_id, actor):
    with doctor_lock(doctor_id) as doctor:
        entry = _entry(entry_id, "in_room")
        entry.state, entry.ended_at = "done", clock.now()
        entry.save(update_fields=["state", "ended_at"])
        Appointment.objects.filter(pk=entry.appointment_id).update(status="completed")
        notify(entry.appointment, "visit_done")
        audit(actor, "visit_done", doctor, entry.appointment.token)
        _changed(doctor, entry.date)


def miss(entry_id, doctor_id, actor):
    with doctor_lock(doctor_id) as doctor:
        entry = _entry(entry_id, "called")
        entry.state = "missed"
        entry.save(update_fields=["state"])
        notify(entry.appointment, "missed")
        audit(actor, "missed", doctor, entry.appointment.token)
        _changed(doctor, entry.date)


def rejoin(entry_id, doctor_id, actor):
    """A missed patient goes behind the next few people, as the clinic has set."""
    with doctor_lock(doctor_id) as doctor:
        entry = _entry(entry_id, "missed")
        entry.state, entry.stepped_out, entry.return_alert_sent = "waiting", False, False
        waiting = list(QueueEntry.objects.filter(doctor=doctor, date=entry.date, state="waiting"))
        entry.rank = _rank_at(waiting, doctor.hospital.rejoin_after, entry.rank)
        entry.priority = False
        entry.save(update_fields=["state", "stepped_out", "return_alert_sent", "rank", "priority"])
        audit(actor, "rejoined", doctor, entry.appointment.token)
        _changed(doctor, entry.date)


def _rank_at(others, index, fallback):
    """A rank that places someone at `index` among `others`, after any priority cases."""
    ranks = [e.rank for e in others if not e.priority]
    index = max(index - (len(others) - len(ranks)), 0)
    if not ranks:
        return fallback
    if index == 0:
        return ranks[0] - 1
    if index >= len(ranks):
        return ranks[-1] + 0.5
    return (ranks[index - 1] + ranks[index]) / 2


def move(entry_id, doctor_id, direction, reason, actor):
    """Reception's administrative change. It can never pass a priority case."""
    with doctor_lock(doctor_id) as doctor:
        entry = _entry(entry_id, "waiting")
        if entry.priority:
            raise RuleError("priority_locked")
        waiting = list(QueueEntry.objects.filter(doctor=doctor, date=entry.date, state="waiting"))
        index = waiting.index(entry)
        target = index - 1 if direction == "up" else index + 1
        if not 0 <= target < len(waiting) or waiting[target].priority:
            raise RuleError("cannot_move_further")
        waiting.remove(entry)
        entry.rank = _rank_at(waiting, target, entry.rank)
        entry.save(update_fields=["rank"])
        audit(actor, "place_changed", doctor, entry.appointment.token, direction=direction, reason=reason)
        _changed(doctor, entry.date)


def set_priority(entry_id, doctor_id, level, actor):
    """Clinical staff only. The app records the decision, it does not make it."""
    with doctor_lock(doctor_id) as doctor:
        entry = _entry(entry_id, "waiting")
        entry.priority = level == "priority"
        if level == "emergency":
            # Care happens outside this queue, so the visit simply leaves it.
            entry.state, entry.ended_at = "emergency", clock.now()
            Appointment.objects.filter(pk=entry.appointment_id).update(status="completed")
            booking.close_requests(entry.appointment, "withdrawn", actor)
        entry.save(update_fields=["priority", "state", "ended_at"])
        audit(actor, f"priority_{level}", doctor, entry.appointment.token)
        if level != "usual":
            for visit in recovery.affected_today(doctor, entry.date).exclude(pk=entry.appointment_id):
                if hasattr(visit, "entry"):
                    notify(visit, "urgent_first")
        _changed(doctor, entry.date)


def set_stepped_out(entry_id, doctor_id, value, actor):
    with doctor_lock(doctor_id) as doctor:
        entry = _entry(entry_id, "waiting")
        if value and not doctor.hospital.allow_wait_elsewhere:
            raise RuleError("must_wait_inside")
        entry.stepped_out = value
        entry.save(update_fields=["stepped_out"])
        audit(actor, "stepped_out" if value else "in_waiting_area", doctor, entry.appointment.token)
        publish(doctor)


def announce_delay(doctor_id, minutes, reason, message_en, message_ta, actor):
    with doctor_lock(doctor_id) as doctor:
        now = clock.now()
        previous = open_delay(doctor, now.date())
        visits = list(recovery.affected_today(doctor, now.date()))
        before = DayPlan(doctor, now.date())
        was = {v.id: before.estimate(v) for v in visits}
        if previous:
            previous.cleared_at = now
            previous.save(update_fields=["cleared_at"])
        delay = DelayEvent.objects.create(
            doctor=doctor, date=now.date(), minutes=minutes, reason=reason, message_en=message_en,
            message_ta=message_ta, announced_by=actor, announced_at=now,
            resumes_at=now + timedelta(minutes=minutes),
        )
        for visit in visits:
            old = was[visit.id]
            notify(
                visit, "delay", minutes=minutes, message_en=message_en, message_ta=message_ta,
                was_low=old and old.start_low.isoformat(), was_high=old and old.start_high.isoformat(),
            )
        audit(actor, "delay_announced", doctor, minutes=minutes, reason=reason)
        publish(doctor)
        return delay, len(visits)


def clear_delay(doctor_id, actor):
    with doctor_lock(doctor_id) as doctor:
        now = clock.now()
        delay = open_delay(doctor, now.date())
        if not delay:
            raise RuleError("no_delay")
        delay.cleared_at = now
        delay.save(update_fields=["cleared_at"])
        for visit in recovery.affected_today(doctor, now.date()):
            notify(visit, "delay_cleared")
        audit(actor, "delay_cleared", doctor)
        publish(doctor)


def set_available(doctor_id, value, actor):
    with doctor_lock(doctor_id) as doctor:
        doctor.is_available = value
        doctor.save(update_fields=["is_available"])
        audit(actor, "doctor_available" if value else "doctor_unavailable", doctor)
        publish(doctor)
