from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from clinic.models import DelayEvent
from clinic.services.ai import delay


class MadeUpDoctor:
    name, name_ta = "Doctor A", "மருத்துவர் A"


class Command(BaseCommand):
    help = "Makes one small Gemini call with made-up data and says whether the reply passed every check."

    def handle(self, *args, **options):
        reply = delay.draft(MadeUpDoctor, 40, DelayEvent.Reason.NONE, "calm")
        if reply["source"] == "local":
            raise CommandError(f"No AI answer: {reply['reason_code']}. The app still works with its standard wording.")
        who = "The practice stand-in, NOT Gemini," if reply["simulated"] else f"Gemini ({settings.GEMINI_MODEL})"
        self.stdout.write(f"{who} answered, and the reply passed every check.\n\n"
                          f"{reply['data']['message_en']}\n\n{reply['data']['message_ta']}")
