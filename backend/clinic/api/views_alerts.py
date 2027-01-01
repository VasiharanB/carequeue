"""Alerts in both directions. Patients hear about delays, calls and answers. Staff hear about bookings,
changes, arrivals and late patients. Each list is made from records that already exist."""

from datetime import timedelta

from django.db.models import Q
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .. import clock
from ..models import AuditLog, Notification

FROM_PATIENTS = [
    "booked", "cancelled", "checked_in", "move_requested", "move_confirmed", "move_declined", "move_withdrawn",
    "help_requested", "patient_late",
]
FROM_THE_DESK = ["delay_announced", "delay_cleared", "test_first_asked"]


def for_patient(user, since):
    found = Notification.objects.filter(appointment__patient__user=user, created_at__gte=since).select_related(
        "appointment__doctor"
    ).order_by("-id")[:30]
    return [
        {"id": n.id, "kind": n.kind, "params": n.params, "at": n.created_at, "visit": n.appointment_id,
         "doctor": {"name": n.appointment.doctor.name, "name_ta": n.appointment.doctor.name_ta, "room": n.appointment.doctor.room}}
        for n in found
    ]


def for_staff(user, since):
    wanted = Q(action__in=FROM_PATIENTS, actor__role="patient")
    found = AuditLog.objects.filter(hospital=user.hospital, created_at__gte=since).exclude(doctor=None)
    if user.role == "doctor":
        found = found.filter(doctor__user=user)
        wanted |= Q(action__in=FROM_THE_DESK) & ~Q(actor=user)
    return [
        {"id": a.id, "kind": a.action, "params": a.detail, "at": a.created_at, "token": a.token, "doctor_id": a.doctor_id,
         "doctor": {"name": a.doctor.name, "name_ta": a.doctor.name_ta, "room": a.doctor.room}}
        for a in found.filter(wanted).select_related("doctor").order_by("-id")[:30]
    ]


class SeenInput(serializers.Serializer):
    seen = serializers.IntegerField(min_value=0)


class Alerts(APIView):
    def get(self, request):
        user = request.user
        since = clock.now() - timedelta(days=7)
        items = for_patient(user, since) if user.role == "patient" else for_staff(user, since)
        return Response({"seen": user.alerts_seen, "items": items})

    def post(self, request):
        data = SeenInput(data=request.data)
        data.is_valid(raise_exception=True)
        request.user.alerts_seen = max(request.user.alerts_seen, data.validated_data["seen"])
        request.user.save(update_fields=["alerts_seen"])
        return self.get(request)
