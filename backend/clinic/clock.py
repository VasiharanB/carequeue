"""The one place the app asks for the time, so demo mode and tests can move it."""

from datetime import datetime, timedelta

from django.conf import settings
from django.utils import timezone


def now():
    current = timezone.now()
    if settings.DEMO_MODE:
        from .models import DemoClock

        clock = DemoClock.objects.first()
        if clock:
            current += timedelta(seconds=clock.offset_seconds)
    return timezone.localtime(current)


def today():
    return now().date()


def at(date, time):
    return timezone.make_aware(datetime.combine(date, time))


def minutes(time):
    return time.hour * 60 + time.minute
