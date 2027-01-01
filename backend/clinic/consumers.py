import asyncio

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer

from . import clock
from .api.auth import user_for_key
from .models import Appointment

SIGN_IN_SECONDS = 10


class UpdatesConsumer(AsyncJsonWebsocketConsumer):
    """Sends "something changed" to people allowed to know. Never sends records."""

    user = None
    doctors = frozenset()

    async def connect(self):
        await self.accept()
        self.deadline = asyncio.create_task(self._close_if_silent())

    async def _close_if_silent(self):
        await asyncio.sleep(SIGN_IN_SECONDS)
        if not self.user:
            await self.close(code=4401)

    async def receive_json(self, content, **kwargs):
        if self.user or not isinstance(content, dict) or content.get("type") != "auth":
            return
        user = await database_sync_to_async(user_for_key)(str(content.get("token", "")))
        if not user:
            await self.close(code=4401)
            return
        self.user = user
        self.deadline.cancel()
        if user.role == "patient":
            await self.channel_layer.group_add(f"person.{user.id}", self.channel_name)
            await self._join_doctors()
        else:
            await self.channel_layer.group_add(f"staff.{user.hospital_id}", self.channel_name)
        await self.send_json({"type": "ready"})

    @database_sync_to_async
    def _doctors(self):
        clock.use(self.user.hospital)
        return frozenset(
            Appointment.objects.filter(
                patient__user=self.user, date__gte=clock.today(), status__in=["booked", "checked_in"]
            ).values_list("doctor_id", flat=True)
        )

    async def _join_doctors(self):
        wanted = await self._doctors()
        for doctor in wanted - self.doctors:
            await self.channel_layer.group_add(f"patients.{doctor}", self.channel_name)
        for doctor in self.doctors - wanted:
            await self.channel_layer.group_discard(f"patients.{doctor}", self.channel_name)
        self.doctors = wanted

    async def disconnect(self, code):
        if hasattr(self, "deadline"):
            self.deadline.cancel()
        for doctor in self.doctors:
            await self.channel_layer.group_discard(f"patients.{doctor}", self.channel_name)
        if self.user and self.user.role == "patient":
            await self.channel_layer.group_discard(f"person.{self.user.id}", self.channel_name)
        elif self.user:
            await self.channel_layer.group_discard(f"staff.{self.user.hospital_id}", self.channel_name)

    async def queue_changed(self, event):
        await self.send_json({"type": "changed", "doctor": event["doctor"]})
        if self.user.role == "patient":
            await self._join_doctors()
