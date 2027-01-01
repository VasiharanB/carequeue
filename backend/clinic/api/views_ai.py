"""Optional AI help. These views read and explain. None of them changes a record."""

from django.conf import settings
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from .. import clock
from ..models import DelayEvent
from ..services.ai import assistant, delay, feedback, operations, recovery
from . import present
from .views_patient import PatientView
from .auth import IsAdmin
from .views_staff import AdminView, QueueAction, Report


class AIThrottle(UserRateThrottle):
    scope = "ai"

    def get_rate(self):
        return f"{settings.AI_REQUESTS_PER_MINUTE}/min"


class DayThrottle(AIThrottle):
    """One person's share of the day."""

    scope = "ai_day"

    def get_rate(self):
        return f"{settings.AI_REQUESTS_PER_PERSON_A_DAY}/day"


class AdminThrottle(AIThrottle):
    """Analysis reads more, so it is allowed half as often."""

    scope = "ai_admin"

    def get_rate(self):
        return f"{max(settings.AI_REQUESTS_PER_MINUTE // 2, 1)}/min"


class Strict(serializers.Serializer):
    """Refuses fields it does not know, so a client cannot slip in its own facts."""

    def to_internal_value(self, data):
        if not isinstance(data, dict) or set(data) - set(self.fields):
            raise serializers.ValidationError({"unknown": ["Unexpected field."]})
        return super().to_internal_value(data)


Locale = lambda: serializers.ChoiceField(["en", "ta"])  # noqa: E731


class ExplainInput(Strict):
    locale = Locale()
    focus = serializers.ChoiceField(
        ["any", "leave_by", "transport_at", "caregiver_until", "commitment"], default="any"
    )


class ExplainRecovery(PatientView):
    throttle_classes = [AIThrottle, DayThrottle]

    def post(self, request, pk):
        d = self.input(ExplainInput)
        return Response(recovery.explain(lambda: self.visit(pk), d["locale"], d["focus"]))


class QuestionInput(Strict):
    locale = Locale()
    question = serializers.CharField(max_length=300)
    visit_id = serializers.IntegerField(required=False, allow_null=True)


class Assistant(PatientView):
    throttle_classes = [AIThrottle, DayThrottle]

    def post(self, request):
        d = self.input(QuestionInput)
        pk = d.get("visit_id")
        if pk is not None:
            self.visit(pk)  # Someone else's visit ends here, before any AI call.
        load = lambda: None if pk is None else present.visit(self.visit(pk))  # noqa: E731
        return Response(assistant.answer(d["question"], d["locale"], request.user.hospital, load))


class DraftInput(Strict):
    minutes = serializers.IntegerField(min_value=5, max_value=240)
    reason = serializers.ChoiceField(DelayEvent.Reason.choices)
    tone = serializers.ChoiceField(["calm", "warm", "brief"], default="calm")


class DraftDelay(QueueAction):
    throttle_classes = [AIThrottle, DayThrottle]

    def post(self, request, pk):
        doctor = self.doctor(pk)
        return Response(delay.draft(doctor, **self.input(DraftInput)))


class ThemesInput(Strict):
    period = serializers.ChoiceField(["today", "week", "month", "sample"])
    reviewed = serializers.CharField(max_length=16, default="", allow_blank=True)


class FeedbackThemes(AdminView):
    throttle_classes = [AdminThrottle, DayThrottle]

    def post(self, request):
        return Response(feedback.analyse(request.user.hospital, **self.input(ThemesInput)))


class OperationsInput(Strict):
    period = serializers.ChoiceField(["today"], default="today")
    question = serializers.ChoiceField(operations.QUESTIONS, default="overview")


class Operations(Report):
    """The same figures as the overview page, for admins only."""

    permission_classes = [IsAdmin]
    throttle_classes = [AdminThrottle, DayThrottle]
    http_method_names = ["post", "options"]

    def post(self, request):
        return Response(operations.explain(self.numbers, self.input(OperationsInput)["question"], clock.now))
