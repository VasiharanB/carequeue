from statistics import median

from django.conf import settings
from django.utils import timezone
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .. import clock
from ..models import (
    AiUsage, AuditLog, DelayEvent, Doctor, Feedback, HelpRequest, QueueEntry, RescheduleRequest, User,
)
from ..services import booking, coordinate, demo_space, queue
from ..services.ai import provider
from ..services.common import audit, publish
from ..services.errors import RuleError
from ..services.estimate import open_delay
from . import present
from .auth import IsAdmin, IsReception, IsStaff, RunsQueue


class StaffView(APIView):
    permission_classes = [IsStaff]

    def doctors(self):
        """Staff see their own hospital. A doctor sees only their own queue."""
        found = Doctor.objects.filter(hospital=self.request.user.hospital).select_related("department", "hospital")
        if self.request.user.role == "doctor":
            found = found.filter(user=self.request.user)
        return found.order_by("id")

    def doctor(self, pk):
        return self.doctors().get(pk=pk)

    def entry(self, pk):
        return QueueEntry.objects.get(pk=pk, doctor__in=self.doctors())

    def help(self, pk):
        return HelpRequest.objects.get(pk=pk, appointment__doctor__in=self.doctors())

    def input(self, serializer):
        data = serializer(data=self.request.data)
        data.is_valid(raise_exception=True)
        return data.validated_data

    def queue(self, doctor_id):
        return Response(present.staff_queue(self.doctor(doctor_id), self.request.user))


class Overview(StaffView):
    def get(self, request):
        date = clock.today()
        rows = []
        for d in self.doctors():
            entries = QueueEntry.objects.filter(doctor=d, date=date)
            rows.append(
                {
                    **present.doctor(d),
                    "phone": d.phone,
                    "waiting": entries.filter(state="waiting").count(),
                    "delay": present.delay(DelayEvent.objects.filter(doctor=d, date=date, cleared_at=None).first()),
                }
            )
        first = (
            QueueEntry.objects.filter(doctor__in=self.doctors(), date=date, state="waiting")
            .select_related("doctor", "appointment").order_by("checked_in_at", "id").first()
        )
        data = {
            "now": clock.now(), "doctors": rows, "moves": 0, "helps": 0, "oldest_request": None,
            "longest_wait": first and {
                "token": first.appointment.token, "doctor": first.doctor.name, "since": first.checked_in_at,
            },
        }
        if request.user.role != "doctor":
            moves = RescheduleRequest.objects.filter(doctor__in=self.doctors(), status="waiting_staff")
            helps = HelpRequest.objects.filter(appointment__doctor__in=self.doctors(), resolved_at=None)
            asked = [*moves.values_list("created_at", flat=True), *helps.values_list("created_at", flat=True)]
            data |= {"moves": len(moves), "helps": len(helps), "oldest_request": min(asked, default=None)}
        if request.user.role == "reception":
            data["checkin_code"] = request.user.hospital.checkin_code
        return Response(data)


class Queue(StaffView):
    def get(self, request, pk):
        return self.queue(pk)


class QueueAction(StaffView):
    permission_classes = [RunsQueue]


class CallNext(QueueAction):
    def post(self, request, pk):
        queue.call_next(self.doctor(pk).id, request.user)
        return self.queue(pk)


class EntryStep(QueueAction):
    steps = {"start": queue.start, "finish": queue.finish, "miss": queue.miss, "rejoin": queue.rejoin}

    def post(self, request, pk, step):
        entry = self.entry(pk)
        self.steps[step](entry.id, entry.doctor_id, request.user)
        return self.queue(entry.doctor_id)


class ShiftInput(serializers.Serializer):
    direction = serializers.ChoiceField(["up", "down"])
    reason = serializers.ChoiceField(["needs_support", "missed_call", "clinic_error", "patient_asked"])


class Shift(StaffView):
    permission_classes = [IsReception]

    def post(self, request, pk):
        entry = self.entry(pk)
        d = self.input(ShiftInput)
        queue.move(entry.id, entry.doctor_id, d["direction"], d["reason"], request.user)
        return self.queue(entry.doctor_id)


class PriorityInput(serializers.Serializer):
    level = serializers.ChoiceField(["emergency", "priority", "usual"])


class Priority(StaffView):
    """Needs a doctor who was given this permission. Reception is refused."""

    def post(self, request, pk):
        entry = self.entry(pk)
        if request.user.role != "doctor" or not entry.doctor.can_set_priority:
            raise RuleError("clinical_staff_only", 403)
        queue.set_priority(entry.id, entry.doctor_id, self.input(PriorityInput)["level"], request.user)
        return self.queue(entry.doctor_id)


class DeskCheckIn(StaffView):
    permission_classes = [IsReception]

    def post(self, request, pk, visit_id):
        visit = self.doctor(pk).appointments.get(pk=visit_id)
        queue.check_in(visit.id, pk, request.user)
        return self.queue(pk)


class WalkInInput(serializers.Serializer):
    name = serializers.CharField(max_length=80)
    phone = serializers.RegexField(r"^(\+?[0-9 ]{10,15})?$", allow_blank=True, default="")


class WalkIn(StaffView):
    permission_classes = [IsReception]

    def post(self, request, pk):
        d = self.input(WalkInInput)
        queue.add_walk_in(self.doctor(pk).id, d["name"], d["phone"], request.user)
        return self.queue(pk)


class DelayInput(serializers.Serializer):
    minutes = serializers.IntegerField(min_value=5, max_value=240)
    reason = serializers.ChoiceField(DelayEvent.Reason.choices)
    message_en = serializers.CharField(max_length=300)
    message_ta = serializers.CharField(max_length=400)
    approved = serializers.BooleanField()


class Delay(QueueAction):
    def post(self, request, pk):
        d = self.input(DelayInput)
        if not d.pop("approved"):
            raise RuleError("approval_needed", 400)
        queue.announce_delay(self.doctor(pk).id, actor=request.user, **d)
        return self.queue(pk)

    def delete(self, request, pk):
        queue.clear_delay(self.doctor(pk).id, request.user)
        return self.queue(pk)


class AvailabilityInput(serializers.Serializer):
    available = serializers.BooleanField()


class Availability(QueueAction):
    def post(self, request, pk):
        queue.set_available(self.doctor(pk).id, self.input(AvailabilityInput)["available"], request.user)
        return self.queue(pk)


class ReceptionOrAdmin(StaffView):
    def check_permissions(self, request):
        super().check_permissions(request)
        if request.user.role == "doctor":
            self.permission_denied(request)


class Requests(StaffView):
    def get(self, request):
        moves = RescheduleRequest.objects.filter(
            doctor__in=self.doctors(), status__in=RescheduleRequest.OPEN
        ).select_related("appointment__patient", "appointment__doctor").order_by("created_at")
        helps = HelpRequest.objects.filter(
            appointment__doctor__in=self.doctors(), resolved_at=None
        ).select_related("appointment__patient", "appointment__doctor").order_by("created_at")
        return Response(
            {
                "moves": [present.staff_move(m) for m in moves],
                "helps": [
                    {
                        **present.help_request(h), "topic": h.topic, "created_at": h.created_at,
                        "visit_id": h.appointment_id, "token": h.appointment.token,
                        "name": h.appointment.patient.name,
                        "doctor": {"id": h.appointment.doctor_id, "name": h.appointment.doctor.name},
                        "commitments": [
                            {"id": c.id, "label": c.label, "time": present.hm(c.time), "order_rule": c.order_rule}
                            for c in h.appointment.commitments.order_by("time")
                        ],
                    }
                    for h in helps
                ],
            }
        )


class DecideInput(serializers.Serializer):
    decision = serializers.ChoiceField(["confirmed", "declined", "withdrawn"])


class Decide(StaffView):
    permission_classes = [IsReception]

    def post(self, request, pk):
        found = RescheduleRequest.objects.get(pk=pk, doctor__in=self.doctors())
        booking.decide_move(found.id, found.doctor_id, self.input(DecideInput)["decision"], request.user, "staff")
        return Response({"ok": True})


class OfferInput(serializers.Serializer):
    date = serializers.DateField()
    slot = serializers.TimeField()


class Offer(StaffView):
    """Reception suggests a new time. Nothing changes until the patient accepts."""

    permission_classes = [IsReception]

    def post(self, request, pk, visit_id):
        visit = self.doctor(pk).appointments.select_related("patient").get(pk=visit_id)
        if not visit.patient.user_id:
            raise RuleError("no_app")
        d = self.input(OfferInput)
        booking.request_move(visit.id, pk, d["date"], d["slot"], request.user, by_staff=True)
        return self.queue(pk)


class LabInput(serializers.Serializer):
    commitment = serializers.IntegerField()
    new_time = serializers.TimeField()


class AskOrder(StaffView):
    """Reception has spoken to the lab. The doctor is asked next."""

    permission_classes = [IsReception]

    def post(self, request, pk):
        d = self.input(LabInput)
        coordinate.ask_doctor(self.help(pk), d["commitment"], d["new_time"], request.user)
        return Response({"ok": True})


class OrderAnswerInput(serializers.Serializer):
    agreed = serializers.BooleanField()


class AnswerOrder(StaffView):
    """Only the treating doctor can agree to change the order of care."""

    def post(self, request, pk):
        if request.user.role != "doctor":
            raise RuleError("clinical_staff_only", 403)
        coordinate.doctor_answer(self.help(pk), self.input(OrderAnswerInput)["agreed"], request.user)
        return Response({"ok": True})


class ResolveHelp(StaffView):
    permission_classes = [IsReception]

    def post(self, request, pk):
        coordinate.close(self.help(pk), request.user)
        return Response({"ok": True})


class Report(ReceptionOrAdmin):
    def get(self, request):
        return Response(self.numbers())

    def numbers(self):
        date = clock.today()
        rows, all_waits, clashes = [], [], 0
        for d in self.doctors():
            clashes += sum(1 for r in present.staff_queue(d, self.request.user)["rows"] if r["conflicts"])
            entries = QueueEntry.objects.filter(doctor=d, date=date)
            waits = [
                (e.called_at - e.checked_in_at).total_seconds() / 60 for e in entries if e.called_at
            ]
            all_waits += waits
            delay = present.delay(open_delay(d, date))
            rows.append(
                {
                    "doctor": d.name,
                    "seen": entries.filter(state="done").count(),
                    "waiting": entries.filter(state="waiting").count(),
                    "missed": entries.filter(state="missed").count(),
                    "median_wait": round(median(waits)) if waits else None,
                    "delay_minutes": delay["minutes"] if delay else 0,
                    "delays": d.delays.filter(date=date).count(),
                }
            )
        moves = RescheduleRequest.objects.filter(doctor__in=self.doctors(), created_at__date=date)
        feedback = Feedback.objects.filter(appointment__doctor__in=self.doctors())
        return {
            "doctors": rows,
            "median_wait": round(median(all_waits)) if all_waits else None,
            "moves_requested": moves.count(),
            "moves_confirmed": moves.filter(status="confirmed").count(),
            "help_requests": HelpRequest.objects.filter(
                appointment__doctor__in=self.doctors(), created_at__date=date
            ).count(),
            "feedback_count": feedback.count(),
            "feedback_knew_wait": feedback.filter(knew_wait="yes").count(),
            "comments": [f.comment for f in feedback.exclude(comment="").order_by("-id")[:5]],
            "clashes": clashes,
        }


class AdminView(StaffView):
    permission_classes = [IsAdmin]


class Audit(AdminView):
    def get(self, request):
        logs = AuditLog.objects.filter(hospital=request.user.hospital).select_related("actor", "doctor")[:100]
        return Response(
            [
                {
                    "id": a.id, "at": a.created_at, "action": a.action, "token": a.token, "detail": a.detail,
                    # A patient's name never appears in the log.
                    "actor": None if not a.actor or a.actor.role == "patient" else a.actor.display_name,
                    "role": a.actor.role if a.actor else None,
                    "doctor": a.doctor.name if a.doctor else None,
                }
                for a in logs
            ]
        )


class SettingsInput(serializers.Serializer):
    allow_wait_elsewhere = serializers.BooleanField()
    return_when_ahead = serializers.IntegerField(min_value=1, max_value=10)
    late_grace_minutes = serializers.IntegerField(min_value=0, max_value=60)
    rejoin_after = serializers.IntegerField(min_value=0, max_value=10)


class HospitalSettings(AdminView):
    def get(self, request):
        return Response(SettingsInput(request.user.hospital).data)

    def put(self, request):
        d = self.input(SettingsInput)
        for key, value in d.items():
            setattr(request.user.hospital, key, value)
        request.user.hospital.save()
        audit(request.user, "settings_changed", **d)
        for doctor in self.doctors():
            publish(doctor)
        return self.get(request)


class Status(AdminView):
    """Which private settings the server found. Never their values."""

    def get(self, request):
        used = AiUsage.objects.filter(date=timezone.localdate()).values_list("calls", flat=True).first()
        return Response({
            "live": settings.LIVE_CLINIC,
            "database": bool(settings.DATABASE_URL),
            "phones": Doctor.objects.filter(hospital=request.user.hospital).exclude(phone="").count(),
            "doctors": self.doctors().count(),
            "ai": provider.configured(),
            "ai_used": used or 0,
            "ai_limit": settings.AI_REQUESTS_PER_DAY,
        })


class AccountInput(serializers.Serializer):
    is_active = serializers.BooleanField(required=False)
    can_set_priority = serializers.BooleanField(required=False)


class Accounts(AdminView):
    def get(self, request):
        people = User.objects.filter(hospital=request.user.hospital).exclude(role="patient").order_by("role", "id")
        return Response(
            [
                {
                    "id": u.id, "name": u.display_name, "username": demo_space.plain(u.username), "role": u.role,
                    "is_active": u.is_active,
                    "phone": u.doctor.phone if hasattr(u, "doctor") else "",
                    "can_set_priority": u.doctor.can_set_priority if hasattr(u, "doctor") else None,
                }
                for u in people
            ]
        )

    def patch(self, request, pk):
        person = User.objects.exclude(role="patient").get(pk=pk, hospital=request.user.hospital)
        d = self.input(AccountInput)
        if "is_active" in d:
            if person == request.user:
                raise RuleError("own_account")
            person.is_active = d["is_active"]
            person.save(update_fields=["is_active"])
            if not person.is_active:
                person.tokens.all().delete()
        if "can_set_priority" in d and hasattr(person, "doctor"):
            person.doctor.can_set_priority = d["can_set_priority"]
            person.doctor.save(update_fields=["can_set_priority"])
        audit(request.user, "account_changed", account=demo_space.plain(person.username), **d)
        return self.get(request)
