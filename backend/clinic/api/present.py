"""Turns records into the exact data each person may see."""

from .. import clock
from ..models import QueueEntry, RescheduleRequest
from ..services import demo_space, recovery
from ..services.estimate import DayPlan, open_delay


def hm(time):
    return time.strftime("%H:%M") if time else None


def user(u):
    data = {
        "id": u.id,
        "username": demo_space.plain(u.username),
        "name": u.display_name,
        "role": u.role,
        "language": u.language,
        "hospital": {"name": u.hospital.name, "name_ta": u.hospital.name_ta},
    }
    if u.role == "doctor" and hasattr(u, "doctor"):
        data["doctor_id"] = u.doctor.id
        data["can_set_priority"] = u.doctor.can_set_priority
    return data


def doctor(d):
    return {
        "id": d.id,
        "name": d.name,
        "name_ta": d.name_ta,
        "room": d.room,
        "department": {"id": d.department_id, "name": d.department.name, "name_ta": d.department.name_ta},
        "is_available": d.is_available,
        "portrait": d.portrait,
    }


def estimate(e):
    return e and {
        "ahead": e.ahead,
        "start_low": e.start_low,
        "start_high": e.start_high,
        "finish_low": e.finish_low,
        "finish_high": e.finish_high,
    }


def delay(d):
    return d and {
        "minutes": d.minutes,
        "reason": d.reason,
        "message_en": d.message_en,
        "message_ta": d.message_ta,
        "announced_at": d.announced_at,
        "resumes_at": d.resumes_at,
    }


def move(r):
    return r and {
        "id": r.id,
        "status": r.status,
        "from_date": r.from_date,
        "from_slot": hm(r.from_slot),
        "to_date": r.to_date,
        "to_slot": hm(r.to_slot),
        "created_at": r.created_at,
    }


def help_request(h):
    return h and {
        "id": h.id,
        "created_at": h.created_at,
        "label": h.commitment.label if h.commitment else None,
        "label_ta": h.commitment.label_ta if h.commitment else None,
        "new_time": hm(h.new_time),
        "lab_agreed": h.lab_agreed,
        "doctor_agreed": h.doctor_agreed,
    }


def clash(c):
    return {**c, "time": hm(c["time"])}


def visit_brief(v):
    entry = getattr(v, "entry", None)
    return {
        "id": v.id,
        "token": v.token,
        "date": v.date,
        "slot": hm(v.slot),
        "status": v.status,
        "state": entry.state if entry else None,
        "doctor": doctor(v.doctor),
        "has_feedback": hasattr(v, "feedback"),
    }


def visit(v):
    """One patient's own visit. Other people appear as token numbers only."""
    entry = getattr(v, "entry", None)
    is_today = v.date == clock.today()
    active = v.status in ("booked", "checked_in")
    plan = DayPlan(v.doctor, v.date) if active else None
    waiting = active and (not entry or entry.state == "waiting")
    est = plan.estimate(v) if waiting else None

    track = []
    if entry and entry.state == "waiting":
        if plan.active:
            track.append({"token": plan.active.appointment.token, "state": plan.active.state})
        queue = QueueEntry.objects.filter(doctor=v.doctor, date=v.date, state="waiting").select_related(
            "appointment"
        )
        for other in queue:
            track.append(
                {"token": other.appointment.token, "state": "you" if other.pk == entry.pk else "waiting"}
            )
            if other.pk == entry.pk:
                break

    budget = getattr(v, "time_constraint", None)
    last = v.reschedules.order_by("-id").first()
    return {
        **visit_brief(v),
        "now": clock.now(),
        "is_today": is_today,
        "entry": entry
        and {
            "state": entry.state,
            "stepped_out": entry.stepped_out,
            "priority": entry.priority,
            "called_at": entry.called_at,
            "checked_in_at": entry.checked_in_at,
        },
        "return_when_ahead": v.hospital.return_when_ahead,
        "allow_wait_elsewhere": v.hospital.allow_wait_elsewhere,
        "estimate": estimate(est),
        "track": track,
        "delay": delay(open_delay(v.doctor, v.date)) if is_today and active else None,
        "conflicts": [clash(c) for c in recovery.conflicts(v, est)],
        "time_budget": {
            "leave_by": hm(budget and budget.leave_by),
            "transport_at": hm(budget and budget.transport_at),
            "caregiver_until": hm(budget and budget.caregiver_until),
        },
        "commitments": [
            {
                "id": c.id,
                "label": c.label,
                "label_ta": c.label_ta,
                "time": hm(c.time),
                "minutes": c.minutes,
                "order_rule": c.order_rule,
                "added_by_patient": c.added_by_patient,
            }
            for c in v.commitments.order_by("time")
        ],
        "move": move(last),
        "help": help_request(v.help_requests.filter(resolved_at=None).first()),
        "consult_minutes": v.doctor.consult_minutes,
        "notifications": [
            {"id": n.id, "kind": n.kind, "params": n.params, "created_at": n.created_at, "read": bool(n.read_at)}
            for n in v.notifications.order_by("-id")[:20]
        ],
    }


def option(o):
    data = {"kind": o["kind"]}
    if "estimate" in o:
        data["estimate"] = estimate(o["estimate"])
        data["conflicts"] = [clash(c) for c in o["conflicts"]]
    if "return_by" in o:
        data["return_by"] = o["return_by"]
    if "slots" in o:
        data["slots"] = [
            {
                "date": s["date"],
                "slot": hm(s["slot"]),
                "same_day": s["same_day"],
                "estimate": estimate(s["estimate"]),
                "conflicts": [clash(c) for c in s["conflicts"]],
            }
            for s in o["slots"]
        ]
    return data


def staff_queue(d, viewer):
    """The working list for one doctor. Limits are shown as facts, not advice."""
    date = clock.today()
    plan = DayPlan(d, date)
    rows = []
    entries = (
        QueueEntry.objects.filter(doctor=d, date=date)
        .select_related("appointment__patient", "appointment__time_constraint")
        .prefetch_related("appointment__commitments", "appointment__help_requests", "appointment__reschedules")
    )
    for entry in entries:
        v = entry.appointment
        v.doctor, v.hospital = d, d.hospital
        est = plan.estimate(v) if entry.state == "waiting" else None
        rows.append(
            {
                "id": entry.id,
                "visit_id": v.id,
                "token": v.token,
                "name": v.patient.name,
                "phone": v.patient.phone,
                "has_app": bool(v.patient.user_id),
                "slot": hm(v.slot),
                "walk_in": v.walk_in,
                "state": entry.state,
                "priority": entry.priority,
                "stepped_out": entry.stepped_out,
                "called_at": entry.called_at,
                "started_at": entry.started_at,
                "ended_at": entry.ended_at,
                "estimate": estimate(est),
                "conflicts": [clash(c) for c in recovery.conflicts(v, est)],
                "commitments": [{"label": c.label, "time": hm(c.time)} for c in v.commitments.all()],
                "limits": [{"kind": k, "time": hm(t)} for k, t in recovery.limits(v)],
                "help_open": any(h.resolved_at is None for h in v.help_requests.all()),
                "move_open": any(r.status in RescheduleRequest.OPEN for r in v.reschedules.all()),
            }
        )
    expected = d.appointments.filter(date=date, status="booked").select_related("patient").order_by("slot")
    return {
        "now": clock.now(),
        "doctor": doctor(d),
        "can_set_priority": viewer.role == "doctor" and d.can_set_priority,
        "delay": delay(plan.delay),
        "affected": recovery.affected_today(d, date).count(),
        "rows": rows,
        "expected": [
            {"visit_id": v.id, "token": v.token, "name": v.patient.name, "phone": v.patient.phone, "slot": hm(v.slot)}
            for v in expected
        ],
    }


def staff_move(r):
    v = r.appointment
    return {
        **move(r),
        "token": v.token,
        "name": v.patient.name,
        "doctor": {"id": v.doctor_id, "name": v.doctor.name},
        "visit_id": v.id,
        "minutes": v.doctor.consult_minutes,
        "estimate": estimate(DayPlan(v.doctor, v.date).estimate(v)),
        "slot_free": not v.doctor.appointments.filter(date=r.to_date, slot=r.to_slot)
        .exclude(status="cancelled")
        .exists(),
        "limits": [{"kind": k, "time": hm(t)} for k, t in recovery.limits(v)],
        "commitments": [
            {"label": c.label, "time": hm(c.time), "minutes": c.minutes} for c in v.commitments.order_by("time")
        ],
    }
