"""Patient Time Budget and Visit Recovery.

Compares the estimated visit with the limits a patient shared, then lists the
choices that are really available. It never changes a booking and never ranks a
choice as best: each one states its times and what it would clash with.
"""

from datetime import timedelta

from .. import clock
from ..models import Appointment
from . import booking
from .estimate import DayPlan

WAIT_ELSEWHERE_MINUTES = 20
RETURN_BUFFER = timedelta(minutes=10)


def limits(appointment):
    """The patient's own limits for the day, earliest first."""
    budget = getattr(appointment, "time_constraint", None)
    found = []
    if budget:
        for kind in ("leave_by", "transport_at", "caregiver_until"):
            time = getattr(budget, kind)
            if time:
                found.append((kind, time))
    return sorted(found, key=lambda item: item[1])


def conflicts(appointment, estimate, date=None):
    """Clashes, each 'likely' or 'possible'. Limits only apply on the visit day."""
    if not estimate or (date and date != appointment.date):
        return []
    found = []
    for kind, time in limits(appointment):
        limit = clock.at(appointment.date, time)
        if estimate.finish_high > limit:
            level = "likely" if estimate.finish_low >= limit else "possible"
            found.append({"kind": kind, "time": time, "level": level})
    for item in appointment.commitments.all():
        begins = clock.at(appointment.date, item.time)
        ends = begins + timedelta(minutes=item.minutes)
        if estimate.start_low < ends and estimate.finish_high > begins:
            sure = estimate.start_high < ends and estimate.finish_low > begins
            level = "likely" if sure else "possible"
        elif item.order_rule == "after_consult" and estimate.start_low >= ends:
            level = "likely"
        else:
            continue
        found.append(
            {
                "kind": "commitment",
                "label": item.label,
                "label_ta": item.label_ta,
                "time": item.time,
                "level": level,
                "order_rule": item.order_rule,
            }
        )
    return found


def options(appointment):
    entry = getattr(appointment, "entry", None)
    if appointment.status not in ("booked", "checked_in") or (entry and entry.state != "waiting"):
        return []
    plan = DayPlan(appointment.doctor, appointment.date)
    now_estimate = plan.estimate(appointment)
    clashes = conflicts(appointment, now_estimate)
    result = [{"kind": "stay", "estimate": now_estimate, "conflicts": clashes}]

    wait_left = (now_estimate.start_low - clock.now()) if now_estimate else timedelta(0)
    if (
        entry
        and appointment.hospital.allow_wait_elsewhere
        and wait_left >= timedelta(minutes=WAIT_ELSEWHERE_MINUTES)
    ):
        result.append(
            {
                "kind": "wait_elsewhere",
                "estimate": now_estimate,
                "conflicts": clashes,
                "return_by": now_estimate.start_low - RETURN_BUFFER,
            }
        )

    later = []
    after = now_estimate.start_low if now_estimate else clock.now()
    for offset in range(0, 4):
        date = appointment.date + timedelta(days=offset)
        day = plan if offset == 0 else DayPlan(appointment.doctor, date)
        slots = booking.free_slots(appointment.doctor, date)
        if offset == 0:
            slots = [s for s in slots if clock.at(date, s) > after]
        for slot in slots[: 6 if offset == 0 else 3]:
            estimate = day.try_slot(appointment, slot)
            later.append(
                {
                    "date": date,
                    "slot": slot,
                    "estimate": estimate,
                    "conflicts": conflicts(appointment, estimate, date),
                    "same_day": offset == 0,
                }
            )
    result.append({"kind": "later_slot", "slots": later})
    result.append({"kind": "ask_reception"})
    return result


def affected_today(doctor, date):
    """Visits a delay changes: everyone still to be seen."""
    return (
        Appointment.objects.filter(doctor=doctor, date=date, status__in=["booked", "checked_in"])
        .exclude(entry__state__in=["called", "in_room", "done", "emergency"])
        .select_related("patient", "doctor", "hospital")
    )
