import hashlib
import secrets

from django.contrib.auth.models import AbstractUser
from django.db import models
from django.db.models import Q


class Hospital(models.Model):
    name = models.CharField(max_length=120)
    name_ta = models.CharField(max_length=120, blank=True)
    # Printed in the QR code at the front desk, so check-in happens on site.
    checkin_code = models.CharField(max_length=12)
    # Clinic rules that shape what patients are offered.
    allow_wait_elsewhere = models.BooleanField(default=True)
    return_when_ahead = models.PositiveSmallIntegerField(default=1)
    late_grace_minutes = models.PositiveSmallIntegerField(default=15)
    rejoin_after = models.PositiveSmallIntegerField(default=2)
    # Public demo only: whose practice clinic this is, and when they last used it.
    demo_space = models.CharField(max_length=32, null=True, unique=True)
    demo_used_at = models.DateTimeField(null=True)


class User(AbstractUser):
    class Role(models.TextChoices):
        ADMIN = "admin"
        DOCTOR = "doctor"
        RECEPTION = "reception"
        PATIENT = "patient"

    hospital = models.ForeignKey(Hospital, on_delete=models.CASCADE, related_name="users")
    role = models.CharField(max_length=12, choices=Role.choices, default=Role.PATIENT)
    display_name = models.CharField(max_length=80)
    language = models.CharField(max_length=2, choices=[("en", "English"), ("ta", "Tamil")], default="en")
    # Google's own number for a patient who signs in that way. Their address is not kept.
    google_id = models.CharField(max_length=64, null=True, blank=True, unique=True)
    alerts_seen = models.BigIntegerField(default=0)  # The newest alert this person has looked at


class AccessToken(models.Model):
    """Only a hash is stored, so a leaked table cannot be used to sign in."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="tokens")
    key_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()

    @staticmethod
    def hash(key):
        return hashlib.sha256(key.encode()).hexdigest()

    @classmethod
    def issue(cls, user, expires_at):
        key = secrets.token_urlsafe(32)
        cls.objects.create(user=user, key_hash=cls.hash(key), expires_at=expires_at)
        return key


class Department(models.Model):
    hospital = models.ForeignKey(Hospital, on_delete=models.CASCADE, related_name="departments")
    name = models.CharField(max_length=80)
    name_ta = models.CharField(max_length=80, blank=True)


def monday_to_saturday():
    return [0, 1, 2, 3, 4, 5]


class Doctor(models.Model):
    hospital = models.ForeignKey(Hospital, on_delete=models.CASCADE, related_name="doctors")
    department = models.ForeignKey(Department, on_delete=models.PROTECT, related_name="doctors")
    user = models.OneToOneField(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="doctor")
    name = models.CharField(max_length=80)
    name_ta = models.CharField(max_length=80, blank=True)
    room = models.CharField(max_length=20)
    # Which drawn portrait the website shows, and the languages they speak: ["ta", "en"]
    portrait = models.CharField(max_length=20, blank=True)
    speaks = models.JSONField(default=list, blank=True)
    # Seen by signed-in staff only
    phone = models.CharField(max_length=20, blank=True)
    # [["09:00", "13:00"], ["14:00", "17:00"]] on each of these days. Monday is 0.
    sessions = models.JSONField(default=list)
    weekdays = models.JSONField(default=monday_to_saturday)
    slot_minutes = models.PositiveSmallIntegerField(default=10)
    consult_minutes = models.PositiveSmallIntegerField(default=10)
    is_available = models.BooleanField(default=True)
    # Granted per person. Sub-doctors do not receive it by default.
    can_set_priority = models.BooleanField(default=False)


class Patient(models.Model):
    hospital = models.ForeignKey(Hospital, on_delete=models.CASCADE, related_name="patients")
    # Walk-in patients have no account: staff call them by voice.
    user = models.OneToOneField(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="patient")
    name = models.CharField(max_length=80)
    phone = models.CharField(max_length=20, blank=True)
    # Made up to fill the live clinic's days. See services/live.py.
    assumed = models.BooleanField(default=False)


class Appointment(models.Model):
    class Status(models.TextChoices):
        BOOKED = "booked"
        CHECKED_IN = "checked_in"
        COMPLETED = "completed"
        CANCELLED = "cancelled"

    hospital = models.ForeignKey(Hospital, on_delete=models.CASCADE)
    doctor = models.ForeignKey(Doctor, on_delete=models.PROTECT, related_name="appointments")
    patient = models.ForeignKey(Patient, on_delete=models.CASCADE, related_name="appointments")
    date = models.DateField()
    slot = models.TimeField()
    token = models.PositiveIntegerField()
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.BOOKED)
    walk_in = models.BooleanField(default=False)
    created_at = models.DateTimeField()

    class Meta:
        constraints = [
            # The database, not only the code, refuses a double booking.
            models.UniqueConstraint(
                fields=["doctor", "date", "slot"],
                condition=~Q(status="cancelled"),
                name="one_active_booking_per_slot",
            ),
            models.UniqueConstraint(fields=["doctor", "date", "token"], name="one_token_per_doctor_day"),
        ]
        indexes = [models.Index(fields=["doctor", "date", "status"])]


class QueueEntry(models.Model):
    class State(models.TextChoices):
        WAITING = "waiting"
        CALLED = "called"
        IN_ROOM = "in_room"
        DONE = "done"
        MISSED = "missed"
        EMERGENCY = "emergency"  # Taken to emergency care, outside this queue

    appointment = models.OneToOneField(Appointment, on_delete=models.CASCADE, related_name="entry")
    doctor = models.ForeignKey(Doctor, on_delete=models.CASCADE, related_name="entries")
    date = models.DateField()
    state = models.CharField(max_length=10, choices=State.choices, default=State.WAITING)
    # Order is priority first, then rank. Rank starts as the slot in minutes.
    rank = models.FloatField()
    priority = models.BooleanField(default=False)
    stepped_out = models.BooleanField(default=False)
    return_alert_sent = models.BooleanField(default=False)
    checked_in_at = models.DateTimeField()
    called_at = models.DateTimeField(null=True)
    started_at = models.DateTimeField(null=True)
    ended_at = models.DateTimeField(null=True)

    class Meta:
        ordering = ["-priority", "rank", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["doctor", "date"],
                condition=Q(state__in=["called", "in_room"]),
                name="one_patient_at_a_time",
            )
        ]


class TimeConstraint(models.Model):
    """What the patient chose to share about their day. Every field is optional."""

    appointment = models.OneToOneField(Appointment, on_delete=models.CASCADE, related_name="time_constraint")
    leave_by = models.TimeField(null=True)
    transport_at = models.TimeField(null=True)
    caregiver_until = models.TimeField(null=True)


class VisitCommitment(models.Model):
    """Another confirmed appointment in the same visit, such as a test."""

    appointment = models.ForeignKey(Appointment, on_delete=models.CASCADE, related_name="commitments")
    label = models.CharField(max_length=60)
    label_ta = models.CharField(max_length=60, blank=True)
    time = models.TimeField()
    minutes = models.PositiveSmallIntegerField(default=20)
    # Set by the clinic only. Unknown means the app never suggests an order.
    order_rule = models.CharField(
        max_length=14,
        choices=[("unknown", "Not stated"), ("any_order", "Any order"), ("after_consult", "After consultation")],
        default="unknown",
    )
    added_by_patient = models.BooleanField(default=False)


class DelayEvent(models.Model):
    class Reason(models.TextChoices):
        AWAY = "called_away"
        LATE = "arriving_late"
        LONGER = "longer_visits"
        NONE = "none"

    doctor = models.ForeignKey(Doctor, on_delete=models.CASCADE, related_name="delays")
    date = models.DateField()
    minutes = models.PositiveSmallIntegerField()
    reason = models.CharField(max_length=16, choices=Reason.choices)
    message_en = models.CharField(max_length=300)
    message_ta = models.CharField(max_length=400)
    announced_by = models.ForeignKey(User, null=True, on_delete=models.SET_NULL)
    announced_at = models.DateTimeField()
    resumes_at = models.DateTimeField()
    cleared_at = models.DateTimeField(null=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["doctor", "date"], condition=Q(cleared_at=None), name="one_open_delay_per_doctor_day"
            )
        ]


class RescheduleRequest(models.Model):
    class Status(models.TextChoices):
        WAITING_STAFF = "waiting_staff"
        WAITING_PATIENT = "waiting_patient"
        CONFIRMED = "confirmed"
        DECLINED = "declined"
        WITHDRAWN = "withdrawn"

    OPEN = ["waiting_staff", "waiting_patient"]

    appointment = models.ForeignKey(Appointment, on_delete=models.CASCADE, related_name="reschedules")
    doctor = models.ForeignKey(Doctor, on_delete=models.CASCADE)
    from_date = models.DateField()
    from_slot = models.TimeField()
    to_date = models.DateField()
    to_slot = models.TimeField()
    status = models.CharField(max_length=16, choices=Status.choices)
    created_at = models.DateTimeField()
    decided_at = models.DateTimeField(null=True)
    decided_by = models.ForeignKey(User, null=True, on_delete=models.SET_NULL)

    class Meta:
        constraints = [
            # An open request holds its new slot, and each visit has at most one.
            models.UniqueConstraint(
                fields=["doctor", "to_date", "to_slot"],
                condition=Q(status__in=["waiting_staff", "waiting_patient"]),
                name="one_open_hold_per_slot",
            ),
            models.UniqueConstraint(
                fields=["appointment"],
                condition=Q(status__in=["waiting_staff", "waiting_patient"]),
                name="one_open_request_per_visit",
            ),
        ]


class HelpRequest(models.Model):
    appointment = models.ForeignKey(Appointment, on_delete=models.CASCADE, related_name="help_requests")
    topic = models.CharField(
        max_length=16, choices=[("coordinate", "Coordinate my visit"), ("general", "Something else")]
    )
    # Doing a test first needs the doctor, the lab and then the patient to agree.
    # Reception can pass the question on but cannot answer for any of them.
    commitment = models.ForeignKey(VisitCommitment, null=True, on_delete=models.SET_NULL)
    new_time = models.TimeField(null=True)
    lab_agreed = models.BooleanField(default=False)
    doctor_agreed = models.BooleanField(null=True)
    patient_agreed = models.BooleanField(null=True)
    created_at = models.DateTimeField()
    resolved_at = models.DateTimeField(null=True)
    resolved_by = models.ForeignKey(User, null=True, on_delete=models.SET_NULL)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["appointment"], condition=Q(resolved_at=None), name="one_open_help_per_visit"
            )
        ]


class Notification(models.Model):
    """Stored as a kind and values. The app writes the words in the reader's language."""

    appointment = models.ForeignKey(Appointment, on_delete=models.CASCADE, related_name="notifications")
    kind = models.CharField(max_length=30)
    params = models.JSONField(default=dict)
    created_at = models.DateTimeField()
    read_at = models.DateTimeField(null=True)


class Feedback(models.Model):
    appointment = models.OneToOneField(Appointment, on_delete=models.CASCADE, related_name="feedback")
    knew_wait = models.CharField(max_length=8, choices=[("yes", "Yes"), ("partly", "Partly"), ("no", "No")])
    in_time = models.CharField(max_length=8, choices=[("yes", "Yes"), ("no", "No"), ("no_limit", "No limit")])
    comment = models.CharField(max_length=500, blank=True)
    created_at = models.DateTimeField()


class AuditLog(models.Model):
    """Who changed what. Names tokens, never patients or medical details."""

    hospital = models.ForeignKey(Hospital, on_delete=models.CASCADE)
    actor = models.ForeignKey(User, null=True, on_delete=models.SET_NULL)
    action = models.CharField(max_length=40)
    doctor = models.ForeignKey(Doctor, null=True, on_delete=models.SET_NULL)
    token = models.PositiveIntegerField(null=True)
    detail = models.JSONField(default=dict)
    created_at = models.DateTimeField()

    class Meta:
        ordering = ["-id"]


class AiUsage(models.Model):
    """How many calls went to Gemini each day. No questions, no people."""

    date = models.DateField(unique=True)
    calls = models.PositiveIntegerField(default=0)


class DemoClock(models.Model):
    """Demo mode only: shifts the app's time so the story works at any hour."""

    # Set in the public demo, where every visitor has their own clock.
    hospital = models.OneToOneField(Hospital, null=True, on_delete=models.CASCADE)
    offset_seconds = models.IntegerField(default=0)
