"""The live clinic: its departments, doctors and staff accounts.

A student project, not a real clinic. The specialties and hours are assumed. Phone numbers, the
first patient and every password come from private settings, so they are never in this file.
"""

import logging
import secrets
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.hashers import make_password
from django.db import transaction

from . import clock
from .models import Appointment, Department, Doctor, Hospital, Patient, TimeConstraint, User
from .services import booking, demo_space, live

log = logging.getLogger("clinic.setup")
SHORTEST_PASSWORD = 10
MORNING, AFTERNOON = ["09:00", "13:00"], ["14:00", "17:00"]

DOCTORS = [
    {"username": "vasiharan", "name": "Dr. Vasiharan B", "name_ta": "டாக்டர் வசிகரன் பி", "room": "2",
     "department": ("General medicine", "பொது மருத்துவம்"), "portrait": "arun",
     "sessions": [MORNING, ["14:00", "16:00"]], "weekdays": [0, 1, 2, 3, 4, 5]},
    {"username": "shameem", "name": "Dr. Mohammed Shameem S", "name_ta": "டாக்டர் முகமது ஷமீம் எஸ்", "room": "5",
     "department": ("Bones and joints", "எலும்பு மற்றும் மூட்டு"), "portrait": "rahim",
     "sessions": [["10:00", "13:00"], AFTERNOON], "weekdays": [0, 1, 2, 3, 4]},
    {"username": "sivaram", "name": "Dr. Sivaram S", "name_ta": "டாக்டர் சிவராம் எஸ்", "room": "6",
     "department": ("Eye care", "கண் மருத்துவம்"), "portrait": "siva",
     "sessions": [["08:00", "13:00"], ["14:00", "17:00"]], "weekdays": [0, 2, 4, 5]},
]


def phone_key(text):
    """One way to write an Indian mobile number: ten digits, without +91 or a leading 0."""
    digits = "".join(c for c in text if c.isdigit())
    if len(digits) == 12 and digits.startswith("91"):
        return digits[2:]
    return digits[1:] if len(digits) == 11 and digits.startswith("0") else digits


def _password(users, password, name):
    """Gives these accounts the password from the settings. Without one, nobody can sign in to them."""
    if len(password) < SHORTEST_PASSWORD:
        log.warning("%s is missing or shorter than %d characters, so those accounts are closed.", name, SHORTEST_PASSWORD)
        password = None
    first = users[0]
    if password and first.has_usable_password() and first.check_password(password):
        wanted = first.password
    else:
        wanted = make_password(password)
    for user in users:
        if user.password != wanted:
            # A changed password also ends every open sign-in.
            user.tokens.all().delete()
            user.password = wanted
            user.save(update_fields=["password"])


@transaction.atomic
def setup():
    """Makes the clinic, or brings it in line with this file and the settings. Visits are never touched."""
    for old in Hospital.objects.filter(users__username="doctor.a") | Hospital.objects.exclude(demo_space=None):
        demo_space.remove(old)  # A practice clinic from demo mode
    hospital = Hospital.objects.order_by("id").first() or Hospital.objects.create(
        name="City Care Clinic", name_ta="சிட்டி கேர் மருத்துவமனை", checkin_code=f"CARE{secrets.randbelow(9000) + 1000}"
    )

    def account(username, role, name):
        return User.objects.update_or_create(
            username=username, defaults={"hospital": hospital, "role": role, "display_name": name},
            create_defaults={"hospital": hospital, "role": role, "display_name": name, "password": make_password(None)},
        )[0]

    staff = [account("admin", "admin", "Clinic admin"), account("reception", "reception", "Front desk")]
    for number, d in enumerate(DOCTORS):
        user = account(d["username"], "doctor", d["name"])
        staff.append(user)
        phone = settings.DOCTOR_PHONES[number] if number < len(settings.DOCTOR_PHONES) else ""
        department, _ = Department.objects.get_or_create(
            hospital=hospital, name=d["department"][0], defaults={"name_ta": d["department"][1]}
        )
        facts = {"hospital": hospital, "department": department, "phone": phone_key(phone), "speaks": ["ta", "en"],
                 "slot_minutes": 15, "consult_minutes": 10,
                 **{k: d[k] for k in ("name", "name_ta", "room", "portrait", "sessions", "weekdays")}}
        Doctor.objects.update_or_create(
            user=user, defaults=facts, create_defaults={**facts, "can_set_priority": True}
        )
    _password(staff, settings.STAFF_PASSWORD, "STAFF_PASSWORD")
    _first_patient(hospital)
    live.fill_days(hospital)
    return hospital


def _first_patient(hospital):
    name, _, phone = settings.FIRST_PATIENT.rpartition(",")
    name, phone = name.strip(), phone_key(phone)
    if not name or len(phone) < 10:
        return log.warning("FIRST_PATIENT is missing. Write it as: Name,mobile number")
    user, _ = User.objects.update_or_create(
        username=phone, defaults={"hospital": hospital, "role": "patient", "display_name": name},
    )
    patient, _ = Patient.objects.update_or_create(
        user=user, defaults={"hospital": hospital, "name": name, "phone": phone}
    )
    _password([user], settings.PATIENT_PASSWORD, "PATIENT_PASSWORD")
    if Appointment.objects.filter(patient=patient).exists():
        return None
    # Their first visit: the next free time at least an hour away, leaving two hours after it.
    doctor = Doctor.objects.filter(hospital=hospital).order_by("id").first()
    soonest = clock.now() + timedelta(hours=1)
    for day in range(booking.BOOK_AHEAD_DAYS):
        date = clock.today() + timedelta(days=day)
        for slot in booking.open_slots(doctor, date):
            if clock.at(date, slot) >= soonest:
                visit = booking.book(patient, doctor.id, date, slot, user)
                leave = clock.at(date, slot) + timedelta(hours=2)
                TimeConstraint.objects.create(appointment=visit, leave_by=leave.time())
                return visit
    return None
