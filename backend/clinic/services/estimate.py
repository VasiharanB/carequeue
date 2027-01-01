"""Waiting time estimates. Plain arithmetic, no AI, and always a range.

The simulation walks through the day from now: finish the patient inside, add
what is left of an announced delay, then see people in queue order. Someone who
booked an earlier slot but has not arrived counts until their grace runs out.
"""

import heapq
import math
from dataclasses import dataclass
from datetime import datetime, timedelta

from .. import clock
from ..models import Appointment, DelayEvent, QueueEntry

STEP = 5  # Times are rounded outwards to 5 minutes so they do not look exact.


@dataclass
class Estimate:
    ahead: int
    start_low: datetime
    start_high: datetime
    finish_low: datetime
    finish_high: datetime


def round_down(moment):
    return moment - timedelta(
        minutes=moment.minute % STEP, seconds=moment.second, microseconds=moment.microsecond
    )


def round_up(moment):
    down = round_down(moment)
    return down if down == moment else down + timedelta(minutes=STEP)


def open_delay(doctor, date):
    return DelayEvent.objects.filter(doctor=doctor, date=date, cleared_at=None).first()


def consult_minutes(doctor, date):
    """Today's real average once three visits are done, otherwise the set length."""
    done = QueueEntry.objects.filter(
        doctor=doctor, date=date, state="done", started_at__isnull=False, ended_at__isnull=False
    ).values_list("started_at", "ended_at")
    lengths = [(end - start).total_seconds() / 60 for start, end in done]
    if len(lengths) < 3:
        return doctor.consult_minutes
    return min(max(sum(lengths) / len(lengths), 4), 40)


def next_open_moment(doctor, moment):
    """Move a time inside a break to the start of the next session."""
    for start, end in doctor.sessions:
        opens = clock.at(moment.date(), datetime.strptime(start, "%H:%M").time())
        closes = clock.at(moment.date(), datetime.strptime(end, "%H:%M").time())
        if moment < opens:
            return opens
        if moment < closes:
            return moment
    return moment


class DayPlan:
    def __init__(self, doctor, date):
        self.doctor, self.date = doctor, date
        now = clock.now()
        self.length = timedelta(minutes=consult_minutes(doctor, date))
        self.delay = open_delay(doctor, date)
        self.delay_left = timedelta(0)
        if self.delay:
            self.delay_left = max(self.delay.resumes_at - now, timedelta(0))

        self.people = []  # (order, earliest, appointment id)
        self.waiting = []  # The place in line of everyone who has checked in
        self.active = None
        start = now if date == now.date() else clock.at(date, datetime.min.time())
        grace = timedelta(minutes=doctor.hospital.late_grace_minutes)

        for entry in QueueEntry.objects.filter(doctor=doctor, date=date).select_related("appointment"):
            if entry.state in ("called", "in_room"):
                self.active = entry
            elif entry.state == "waiting":
                self.waiting.append((not entry.priority, entry.rank, entry.id))
                self.people.append((self.waiting[-1], start, entry.appointment_id))

        for visit in Appointment.objects.filter(doctor=doctor, date=date, status="booked"):
            slot = clock.at(date, visit.slot)
            if slot + grace + self.delay_left >= start:
                self.people.append(((True, clock.minutes(visit.slot), 0), max(slot, start), visit.id))

        if self.active:
            began = self.active.started_at or now
            start = max(now + timedelta(minutes=2), began + self.length)
        self.opening = next_open_moment(doctor, start + self.delay_left)

    def run(self, extra=None):
        """Expected start for everyone. `extra` tries out one more slot."""
        people = [p for p in self.people if not extra or p[2] != extra[2]]
        if extra:
            people.append(extra)
        people.sort(key=lambda p: p[1])
        ready, starts, moment, index = [], {}, self.opening, 0
        while index < len(people) or ready:
            while index < len(people) and people[index][1] <= moment:
                heapq.heappush(ready, (people[index][0], people[index][2]))
                index += 1
            if not ready:
                moment = next_open_moment(self.doctor, people[index][1])
                continue
            _, visit_id = heapq.heappop(ready)
            starts[visit_id] = moment
            moment = next_open_moment(self.doctor, moment + self.length)
        return starts

    def ahead_of(self, entry):
        """People who have checked in and will be seen first."""
        mine = (not entry.priority, entry.rank, entry.id)
        return sum(place < mine for place in self.waiting)

    def _range(self, start, ahead, floor):
        spread = 3 + 2 * min(ahead, 8) + 0.15 * self.delay_left.total_seconds() / 60
        low = max(start - timedelta(minutes=spread / 2), floor)
        high = start + timedelta(minutes=spread)
        return Estimate(
            ahead=ahead,
            start_low=round_down(low),
            start_high=round_up(high),
            finish_low=round_down(low + self.length),
            finish_high=round_up(high + self.length),
        )

    def estimate(self, appointment):
        starts = self.run()
        if appointment.id not in starts:
            return None
        mine = starts[appointment.id]
        entry = getattr(appointment, "entry", None)
        before = self.ahead_of(entry) if entry else sum(1 for s in starts.values() if s < mine)
        return self._range(mine, before, clock.now())

    def try_slot(self, appointment, slot):
        """What would happen if this visit moved to `slot` on this day."""
        opens = clock.at(self.date, slot)
        extra = ((True, clock.minutes(slot), 0), max(opens, clock.now()), appointment.id)
        starts = self.run(extra)
        mine = starts[appointment.id]
        # Only a backlog that pushes past the slot adds uncertainty.
        late = max((mine - opens).total_seconds() / 60, 0)
        return self._range(mine, math.ceil(late / max(self.length.total_seconds() / 60, 1)), opens)
