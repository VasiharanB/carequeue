"""Fictional data for the demonstration. Every person here is made up.

The story: 9:48 AM. Token 15 is booked with Doctor A at 10:00, has a blood test
at 11:00 and must leave by noon. Then the doctor runs 40 minutes late.
"""

from datetime import datetime, time, timedelta

from django.db import transaction
from django.utils import timezone

from . import clock
from .models import (
    AccessToken, Appointment, AuditLog, DelayEvent, DemoClock, Department, Doctor, Hospital, Patient, QueueEntry,
    TimeConstraint, User, VisitCommitment,
)
from .services import demo_space

PASSWORD = "carequeue-demo"
START = time(9, 48)
DAY = [["08:00", "13:00"], ["14:00", "17:00"]]


@transaction.atomic
def seed(space=None):
    """Makes the clinic, or puts it back to 9:48 AM. `space` names a visitor's clinic in the public demo."""
    values = {"name": "City Care Clinic", "name_ta": "சிட்டி கேர் மருத்துவமனை", "allow_wait_elsewhere": True,
              "return_when_ahead": 1, "late_grace_minutes": 15, "rejoin_after": 2}
    if space:
        values["demo_used_at"] = timezone.now()
    hospital, _ = Hospital.objects.update_or_create(checkin_code="CARE24", demo_space=space, defaults=values)
    # Keep the accounts, so a reset does not sign the presenter out. Visits take their queue
    # places, requests, messages and feedback with them.
    Appointment.objects.filter(hospital=hospital).delete()
    DelayEvent.objects.filter(doctor__hospital=hospital).delete()
    AuditLog.objects.filter(hospital=hospital).delete()
    Patient.objects.filter(hospital=hospital, user=None).delete()

    date = timezone.localdate()
    if date.weekday() == 6:
        date += timedelta(days=1)  # The clinic is closed on Sunday
    offset = clock.at(date, START) - timezone.now()
    DemoClock.objects.update_or_create(
        hospital=hospital if space else None, defaults={"offset_seconds": round(offset.total_seconds())}
    )

    def account(username, role, name, language="en"):
        user, made = User.objects.update_or_create(
            username=demo_space.username(username, hospital),
            defaults={"hospital": hospital, "role": role, "display_name": name, "language": language, "is_active": True},
        )
        if made:
            user.set_password(PASSWORD)
            user.save()
        return user

    def department(name, name_ta):
        return Department.objects.get_or_create(hospital=hospital, name=name, defaults={"name_ta": name_ta})[0]

    general = department("General medicine", "பொது மருத்துவம்")
    bones = department("Bones and joints", "எலும்பு மற்றும் மூட்டு")
    eyes = department("Eye care", "கண் மருத்துவம்")
    account("admin", "admin", "Hospital admin")
    account("reception", "reception", "Front desk")

    def doctor(username, name, name_ta, room, dept, priority):
        user = account(username, "doctor", name)
        return Doctor.objects.update_or_create(
            user=user,
            defaults={"hospital": hospital, "department": dept, "name": name, "name_ta": name_ta, "room": room,
                      "sessions": DAY, "slot_minutes": 10, "consult_minutes": 10, "is_available": True,
                      "can_set_priority": priority},
        )[0]

    a = doctor("doctor.a", "Doctor A", "மருத்துவர் A", "2", general, True)
    b = doctor("doctor.b", "Doctor B", "மருத்துவர் B", "3", general, False)
    c = doctor("doctor.c", "Doctor C", "மருத்துவர் C", "5", bones, True)
    doctor("doctor.d", "Doctor D", "மருத்துவர் D", "6", eyes, False)

    me = account("patient", "patient", "Kavya S.")
    patient, _ = Patient.objects.update_or_create(
        user=me, defaults={"hospital": hospital, "name": "Kavya S.", "phone": ""}
    )

    def visit(doc, token, slot, state=None, who=None, walk_in=False, name=None):
        slot = datetime.strptime(slot, "%H:%M").time()
        person = who or Patient.objects.create(hospital=hospital, name=name or f"Sample patient {doc.name[-1]}{token}")
        begins = clock.at(date, slot)
        status = {None: "booked", "done": "completed"}.get(state, "checked_in")
        booked = Appointment.objects.create(
            hospital=hospital, doctor=doc, patient=person, date=date, slot=slot, token=token, status=status,
            walk_in=walk_in, created_at=begins - timedelta(days=2),
        )
        if state:
            now = clock.at(date, START)
            started = {"done": begins + timedelta(minutes=2), "in_room": now - timedelta(minutes=6)}.get(state)
            QueueEntry.objects.create(
                appointment=booked, doctor=doc, date=date, state=state, rank=clock.minutes(slot) + token / 1000,
                checked_in_at=min(begins, now) - timedelta(minutes=12),
                called_at=started and started - timedelta(minutes=1), started_at=started,
                ended_at=begins + timedelta(minutes=12) if state == "done" else None,
                return_alert_sent=state != "waiting",
            )
        return booked

    for number in range(8):
        visit(a, number + 1, f"{8 + number // 6:02d}:{number % 6 * 10:02d}", "done")
    visit(a, 9, "09:20", "done", walk_in=True)
    visit(a, 10, "09:25", "done", walk_in=True)
    visit(a, 11, "09:30", "in_room")
    visit(a, 12, "09:36", "waiting", walk_in=True, name="Meena R.")
    visit(a, 13, "09:40", "waiting", name="Joseph K.")
    visit(a, 14, "09:50", "waiting", name="Ameena S.")
    mine = visit(a, 15, "10:00", who=patient)
    visit(a, 16, "10:10", "waiting", name="Ravi M.")
    visit(a, 17, "10:30")
    visit(a, 18, "11:40")
    TimeConstraint.objects.create(appointment=mine, leave_by=time(12, 0))
    VisitCommitment.objects.create(
        appointment=mine, label="Blood test", label_ta="இரத்தப் பரிசோதனை", time=time(11, 0), minutes=20,
        order_rule="any_order",
    )

    visit(b, 1, "09:30", "done")
    visit(b, 2, "09:40", "in_room")
    visit(b, 3, "10:00", "waiting")
    visit(b, 4, "10:20")
    visit(c, 1, "09:40", "in_room")
    visit(c, 2, "09:50", "waiting")
    AccessToken.objects.filter(expires_at__lte=timezone.now()).delete()
    return hospital
