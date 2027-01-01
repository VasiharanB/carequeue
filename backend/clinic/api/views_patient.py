from django.db import transaction
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .. import clock
from ..models import Appointment, AuditLog, Feedback, HelpRequest, RescheduleRequest, TimeConstraint, VisitCommitment
from ..services import booking, coordinate, queue, recovery
from ..services.common import audit, publish
from ..services.errors import RuleError
from . import present
from .auth import IsPatient


class PatientView(APIView):
    permission_classes = [IsPatient]

    def visits(self):
        """Every lookup starts here, so a patient can only reach their own visits."""
        return Appointment.objects.filter(patient__user=self.request.user).select_related(
            "doctor__department", "doctor__hospital", "hospital", "patient"
        )

    def visit(self, pk):
        return self.visits().get(pk=pk)

    def reply(self, pk):
        return Response(present.visit(self.visit(pk)))

    def input(self, serializer):
        data = serializer(data=self.request.data)
        data.is_valid(raise_exception=True)
        return data.validated_data


class BookInput(serializers.Serializer):
    doctor = serializers.IntegerField()
    date = serializers.DateField()
    slot = serializers.TimeField()


class Visits(PatientView):
    def get(self, request):
        return Response([present.visit_brief(v) for v in self.visits().order_by("-date", "-slot")[:50]])

    def post(self, request):
        d = self.input(BookInput)
        patient = request.user.patient
        from ..models import Doctor

        Doctor.objects.get(pk=d["doctor"], hospital=request.user.hospital)
        visit = booking.book(patient, d["doctor"], d["date"], d["slot"], request.user)
        return Response(present.visit(self.visit(visit.id)), status=201)


class Visit(PatientView):
    def get(self, request, pk):
        return self.reply(pk)


class CheckInInput(serializers.Serializer):
    code = serializers.CharField(max_length=20)


class CheckIn(PatientView):
    def post(self, request, pk):
        visit = self.visit(pk)
        if self.input(CheckInInput)["code"].strip().upper() != visit.hospital.checkin_code:
            raise RuleError("wrong_code", 400)
        queue.check_in(visit.id, visit.doctor_id, request.user)
        return self.reply(pk)


class CommitmentInput(serializers.Serializer):
    label = serializers.CharField(max_length=60)
    time = serializers.TimeField()
    minutes = serializers.IntegerField(min_value=5, max_value=240, default=20)


class BudgetInput(serializers.Serializer):
    leave_by = serializers.TimeField(allow_null=True)
    transport_at = serializers.TimeField(allow_null=True)
    caregiver_until = serializers.TimeField(allow_null=True)
    commitments = CommitmentInput(many=True, max_length=5)


class TimeBudget(PatientView):
    def put(self, request, pk):
        visit = self.visit(pk)
        d = self.input(BudgetInput)
        added = d.pop("commitments")
        with transaction.atomic():
            TimeConstraint.objects.update_or_create(appointment=visit, defaults=d)
            # Appointments the clinic confirmed cannot be edited from here.
            visit.commitments.filter(added_by_patient=True).delete()
            VisitCommitment.objects.bulk_create(
                VisitCommitment(appointment=visit, added_by_patient=True, **c) for c in added
            )
            publish(visit.doctor)
        return self.reply(pk)


class Recovery(PatientView):
    def get(self, request, pk):
        return Response([present.option(o) for o in recovery.options(self.visit(pk))])


class WaitInput(serializers.Serializer):
    stepped_out = serializers.BooleanField()


class Waiting(PatientView):
    def post(self, request, pk):
        visit = self.visit(pk)
        if not hasattr(visit, "entry"):
            raise RuleError("not_checked_in")
        queue.set_stepped_out(visit.entry.id, visit.doctor_id, self.input(WaitInput)["stepped_out"], request.user)
        return self.reply(pk)


class Rejoin(PatientView):
    def post(self, request, pk):
        visit = self.visit(pk)
        if not hasattr(visit, "entry"):
            raise RuleError("not_checked_in")
        queue.rejoin(visit.entry.id, visit.doctor_id, request.user)
        return self.reply(pk)


class Cancel(PatientView):
    def post(self, request, pk):
        visit = self.visit(pk)
        booking.cancel(visit.id, visit.doctor_id, request.user)
        return self.reply(pk)


class MoveInput(serializers.Serializer):
    date = serializers.DateField()
    slot = serializers.TimeField()


class Move(PatientView):
    def post(self, request, pk):
        visit = self.visit(pk)
        d = self.input(MoveInput)
        booking.request_move(visit.id, visit.doctor_id, d["date"], d["slot"], request.user)
        return self.reply(pk)


class AnswerInput(serializers.Serializer):
    decision = serializers.ChoiceField(["confirmed", "declined", "withdrawn"])


class MoveAnswer(PatientView):
    def post(self, request, pk):
        visit = self.visit(pk)
        decision = self.input(AnswerInput)["decision"]
        open_request = visit.reschedules.filter(status__in=RescheduleRequest.OPEN).first()
        if not open_request:
            raise RuleError("request_closed")
        booking.decide_move(open_request.id, visit.doctor_id, decision, request.user, "patient")
        return self.reply(pk)


class HelpInput(serializers.Serializer):
    topic = serializers.ChoiceField(["coordinate", "general"])


class Help(PatientView):
    def post(self, request, pk):
        visit = self.visit(pk)
        with transaction.atomic():
            _, made = HelpRequest.objects.get_or_create(
                appointment=visit, resolved_at=None,
                defaults={"topic": self.input(HelpInput)["topic"], "created_at": clock.now()},
            )
            if made:
                audit(request.user, "help_requested", visit.doctor, visit.token)
                publish(visit.doctor)
        return self.reply(pk)


class LateInput(serializers.Serializer):
    minutes = serializers.ChoiceField([10, 20, 30])


class Late(PatientView):
    """"I am running late". It tells the doctor and the desk. The place and the time do not change."""

    def post(self, request, pk):
        visit = self.visit(pk)
        minutes = self.input(LateInput)["minutes"]
        if visit.status != "booked" or visit.date != clock.today():
            raise RuleError("visit_not_movable")
        told = AuditLog.objects.filter(action="patient_late", doctor=visit.doctor, token=visit.token, detail__date=str(visit.date))
        if told.count() >= 3:
            raise RuleError("told_already")
        audit(request.user, "patient_late", visit.doctor, visit.token, minutes=minutes, date=str(visit.date))
        publish(visit.doctor)
        return self.reply(pk)


class HelpAnswerInput(serializers.Serializer):
    agreed = serializers.BooleanField()


class HelpAnswer(PatientView):
    """Yes accepts the test-first plan. No withdraws the question at any stage."""

    def post(self, request, pk):
        open_help = self.visit(pk).help_requests.filter(resolved_at=None).first()
        if not open_help:
            raise RuleError("request_closed")
        coordinate.patient_answer(open_help, self.input(HelpAnswerInput)["agreed"], request.user)
        return self.reply(pk)


class ReadNotifications(PatientView):
    def post(self, request, pk):
        self.visit(pk).notifications.filter(read_at=None).update(read_at=clock.now())
        return self.reply(pk)


class FeedbackInput(serializers.Serializer):
    knew_wait = serializers.ChoiceField(["yes", "partly", "no"])
    in_time = serializers.ChoiceField(["yes", "no", "no_limit"])
    comment = serializers.CharField(max_length=500, allow_blank=True, default="")


class GiveFeedback(PatientView):
    def post(self, request, pk):
        visit = self.visit(pk)
        if visit.status != "completed":
            raise RuleError("visit_not_finished")
        if hasattr(visit, "feedback"):
            raise RuleError("feedback_given")
        Feedback.objects.create(appointment=visit, created_at=clock.now(), **self.input(FeedbackInput))
        return self.reply(pk)
