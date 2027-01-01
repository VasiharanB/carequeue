"""Keeps the live clinic's days going on the real clock.

Most patients in the live clinic are assumed: made-up names with a booking and no account. They
fill the next two weeks, and on the day they check in by themselves a little before their time.

While no staff member has used a doctor's queue that day, assumed patients are also seen one after
another, so the website shows a clinic at work. The first thing staff do for a doctor hands that
queue over to them for the day. A person with a real account is never called by this file: the
queue waits for staff to call them.
"""

import logging
import random
from datetime import timedelta

from django.conf import settings
from django.core.cache import cache
from django.db import connection, transaction

from .. import clock
from ..models import (
    Appointment, AuditLog, Doctor, HelpRequest, Hospital, Patient, QueueEntry, RescheduleRequest,
)
from . import booking
from .common import doctor_lock, publish
from .estimate import next_open_moment

log = logging.getLogger("clinic.live")
EVERY_SECONDS = 20
SHARE = 0.4  # of a doctor's times, so there is always room to book
KEEP_DAYS = 60
NAMES = """Aarthi M|Abdul R|Anbu K|Anitha S|Arul P|Bhavani T|Chitra V|Daniel J|Deepa N|Devi R|Dinesh K|Ezhil M|
Farida B|Ganesh V|Gayathri P|Hari S|Ilango T|Indira K|Jaya L|Jenifer A|Karthik R|Kavitha D|Lakshmi N|Latha G|
Mani S|Mary F|Meena C|Murugan P|Nandhini R|Naveen T|Padma V|Prakash J|Priya S|Rajesh M|Rani K|Revathi B|
Saravanan D|Selvi A|Suresh N|Uma G|Valli H|Vimal E""".replace("\n", "").split("|")


def keep_going(get_response):
    """Middleware. Brings the day up to date before the API answers, at most every 20 seconds."""

    def middleware(request):
        if settings.LIVE_CLINIC and request.path.startswith("/api/") and request.path != "/api/health":
            try:
                if cache.add("live-clinic", 1, EVERY_SECONDS):
                    tick()
            except Exception:  # The page must still open.
                log.exception("Could not bring the day up to date")
        return get_response(request)

    return middleware


def tick():
    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute("SELECT pg_try_advisory_xact_lock(25)")
            if not cursor.fetchone()[0]:
                return
        hospital = Hospital.objects.order_by("id").first()
        if not hospital:
            return
        fill_days(hospital)
        for doctor in hospital.doctors.all():
            move_on(doctor.id)


def fill_days(hospital):
    """Books assumed patients for the days that have none yet, and clears what is long over."""
    today = clock.today()
    assumed = Appointment.objects.filter(hospital=hospital, patient__assumed=True)
    days = [today + timedelta(days=n) for n in range(booking.BOOK_AHEAD_DAYS + 1)]
    ready = set(assumed.filter(date__gte=today).values_list("doctor", "date").distinct())
    missing = [
        (doctor, day) for doctor in hospital.doctors.all() for day in days
        if (doctor.id, day) not in ready and booking.all_slots(doctor, day)
    ]
    if not missing:
        return
    # Assumed patients who were never seen because nobody opened the website that day
    assumed.filter(date__lt=today, status__in=["booked", "checked_in"]).delete()
    assumed.filter(date__lt=today - timedelta(days=KEEP_DAYS)).delete()
    _close_past(hospital, today)
    people = {p.name: p for p in Patient.objects.filter(hospital=hospital, assumed=True)}
    for name in NAMES:
        if name not in people:
            people[name] = Patient.objects.create(hospital=hospital, name=name, assumed=True)
    for doctor, day in missing:
        with doctor_lock(doctor.id) as locked:
            _book_day(locked, day, list(people.values()))


def _close_past(hospital, today):
    """A visit from an earlier day that nobody finished must not stay open for ever."""
    past = Appointment.objects.filter(hospital=hospital, date__lt=today)
    RescheduleRequest.objects.filter(
        appointment__in=past, status__in=RescheduleRequest.OPEN
    ).update(status="withdrawn", decided_at=clock.now())
    HelpRequest.objects.filter(appointment__in=past, resolved_at=None).update(resolved_at=clock.now())
    past.filter(status="booked").update(status="cancelled")
    past.filter(status="checked_in").update(status="completed")


def _book_day(doctor, day, people):
    pick = random.Random(f"{doctor.name} {day}")
    taken = set(
        Appointment.objects.filter(doctor=doctor, date=day).exclude(status="cancelled").values_list("slot", flat=True)
    )
    slots = booking.all_slots(doctor, day)
    chosen = [s for s in pick.sample(slots, round(len(slots) * SHARE)) if s not in taken]
    token = booking.next_token(doctor, day)
    Appointment.objects.bulk_create(
        Appointment(
            hospital=doctor.hospital, doctor=doctor, patient=person, date=day, slot=slot, token=token + n,
            created_at=clock.now(),
        )
        for n, (slot, person) in enumerate(zip(sorted(chosen), pick.sample(people, len(chosen)), strict=True))
    )


def _habits(visit):
    """How early this assumed patient comes and how long they stay. Always the same for one visit."""
    pick = random.Random(visit.id)
    return timedelta(minutes=pick.randint(10, 35)), timedelta(minutes=pick.randint(8, 13))


def move_on(doctor_id):
    with doctor_lock(doctor_id) as doctor:
        now = clock.now()
        if not doctor.is_available or not booking.all_slots(doctor, now.date()):
            return
        changed = _arrive(doctor, now)
        staffed = AuditLog.objects.filter(
            doctor=doctor, created_at__gte=clock.at(now.date(), now.time().min), actor__role__in=["reception", "doctor"]
        ).exists()
        if not staffed:
            changed = _see(doctor, now) or changed
        if changed:
            from .queue import _alert_returning

            _alert_returning(doctor, now.date())
            publish(doctor)


def _arrive(doctor, now):
    due = []
    for visit in Appointment.objects.filter(doctor=doctor, date=now.date(), status="booked", patient__assumed=True):
        arrives = clock.at(visit.date, visit.slot) - _habits(visit)[0]
        if arrives <= now:
            due.append(QueueEntry(
                appointment=visit, doctor=doctor, date=visit.date, rank=clock.minutes(visit.slot) + visit.token / 1000,
                checked_in_at=arrives,
            ))
    QueueEntry.objects.bulk_create(due)
    Appointment.objects.filter(pk__in=[e.appointment_id for e in due]).update(status="checked_in")
    return bool(due)


def _see(doctor, now):
    entries = QueueEntry.objects.filter(doctor=doctor, date=now.date()).select_related("appointment__patient")
    changed = False
    free_from = max((e.ended_at for e in entries if e.ended_at), default=None)
    inside = next((e for e in entries if e.state in ("called", "in_room")), None)
    waiting = [e for e in entries if e.state == "waiting"]
    while True:
        if inside:
            if not inside.appointment.patient.assumed or not inside.started_at:
                return changed
            ends = inside.started_at + _habits(inside.appointment)[1]
            if ends > now:
                return changed
            inside.state, inside.ended_at = "done", ends
            inside.save()
            Appointment.objects.filter(pk=inside.appointment_id).update(status="completed")
            free_from, inside, changed = ends, None, True
        if not waiting or not waiting[0].appointment.patient.assumed:
            return changed
        entry = waiting.pop(0)
        visit = entry.appointment
        starts = max(clock.at(visit.date, visit.slot), entry.checked_in_at, free_from or entry.checked_in_at)
        starts = next_open_moment(doctor, starts + timedelta(minutes=1))
        if starts > now:
            return changed
        entry.state, entry.called_at, entry.started_at = "in_room", starts - timedelta(minutes=1), starts
        entry.return_alert_sent = True
        entry.save()
        inside, changed = entry, True
