from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from clinic.demo import PASSWORD, seed
from clinic.models import Hospital


class Command(BaseCommand):
    help = "Reset the fictional demo clinic. Deletes every appointment."

    def add_arguments(self, parser):
        parser.add_argument("--if-empty", action="store_true", help="Do nothing if a clinic already exists.")

    def handle(self, *args, **options):
        if not settings.DEMO_MODE:
            raise CommandError("Set DEMO_MODE=true first. This command deletes appointments.")
        if options["if_empty"] and Hospital.objects.exists():
            return
        seed()
        self.stdout.write(f"Demo clinic ready. Password for every demo account: {PASSWORD}")
