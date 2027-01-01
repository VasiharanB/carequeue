from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from clinic.people import setup


class Command(BaseCommand):
    help = "Make the live clinic, or bring its doctors and accounts in line with the settings. Visits are kept."

    def handle(self, *args, **options):
        if not settings.LIVE_CLINIC:
            raise CommandError("Set LIVE_CLINIC=true first.")
        setup()
        if settings.GEMINI_API_KEY and not settings.GEMINI_API_KEY.isascii():
            self.stderr.write("GEMINI_API_KEY holds characters no key has, such as dots from a shortened key. Copy the full key again.")
        kept = "kept in your database" if settings.DATABASE_URL else "lost when this server restarts, because DATABASE_URL is not set"
        self.stdout.write(f"Clinic ready. Visits are {kept}.")
