from contextlib import contextmanager

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import transaction

from .. import clock
from ..models import AuditLog, Doctor, Notification


@contextmanager
def doctor_lock(doctor_id):
    """Every booking or queue change for a doctor happens one at a time."""
    with transaction.atomic():
        # of=("self",): lock the doctor only, not the shared hospital row.
        yield Doctor.objects.select_for_update(of=("self",)).select_related("hospital").get(pk=doctor_id)


def audit(actor, action, doctor=None, token=None, **detail):
    AuditLog.objects.create(
        hospital=actor.hospital,
        actor=actor,
        action=action,
        doctor=doctor,
        token=token,
        detail=detail,
        created_at=clock.now(),
    )


def notify(appointment, kind, **params):
    Notification.objects.create(
        appointment=appointment, kind=kind, params=params, created_at=clock.now()
    )


def publish(doctor, person=None):
    """After commit, tell connected people that something changed.

    The message carries no patient data. Each client then asks the API, which
    checks what that person may see. `person` is the account behind a new booking, whose
    open pages do not follow this doctor yet.
    """

    def send():
        layer = get_channel_layer()
        push = async_to_sync(layer.group_send)
        event = {"type": "queue.changed", "doctor": doctor.id}
        push(f"staff.{doctor.hospital_id}", event)
        push(f"patients.{doctor.id}", event)
        if person:
            push(f"person.{person}", event)

    transaction.on_commit(send)
