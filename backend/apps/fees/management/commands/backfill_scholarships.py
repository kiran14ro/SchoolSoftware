"""Push the scholarship flags on students into the fee engine.

`Student.is_scholarship` + `scholarship_percent` used to be stored and then read by
nothing, so a scholarship ticked on the admission form never reduced a single rupee
of fee. Saving a student now projects the percentage onto their fee setup, but that
only covers students touched from that day on - this command catches the ones who
were flagged earlier.

It calls exactly the same code path as a save, so the outcome is identical: the
percentage is written to the student's fee setup for every active fee head, and
their UNPAID invoice lines are resynced. Paid and partly-paid charges are never
touched, because that money history is real.

Usage:
  python manage.py backfill_scholarships            # dry run, prints the plan
  python manage.py backfill_scholarships --apply    # actually write
  python manage.py backfill_scholarships --apply --year 1
"""
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import transaction

from apps.fees.services import sync_student_scholarship
from apps.students.models import Student


class Command(BaseCommand):
    help = 'Apply each student\'s scholarship percentage to their fee setup and unpaid charges.'

    def add_arguments(self, parser):
        parser.add_argument('--apply', action='store_true',
                            help='Actually write (default: dry run).')
        parser.add_argument('--year', type=int, default=None,
                            help='Restrict to one academic_year id.')
        parser.add_argument('--clear', action='store_true',
                            help='Instead of applying, take the scholarship back off '
                                 'students who no longer hold one.')

    def handle(self, *args, **options):
        apply_changes = options['apply']
        clearing = options['clear']

        qs = Student.objects.select_related('academic_year').filter(
            academic_year__isnull=False)
        if options['year']:
            qs = qs.filter(academic_year_id=options['year'])
        if clearing:
            # Only students who were flagged but no longer qualify.
            qs = qs.filter(is_scholarship=False, scholarship_percent__gt=0)
        else:
            qs = qs.filter(is_scholarship=True, scholarship_percent__gt=0)

        students = list(qs.order_by('academic_year_id', 'admission_no'))
        if not students:
            self.stdout.write('Nothing to do: no students match.')
            return

        verb = 'Clearing' if clearing else 'Applying'
        self.stdout.write(
            f'{"DRY RUN" if not apply_changes else verb.upper()} — '
            f'{len(students)} student(s):')
        for s in students:
            self.stdout.write(
                f"  {s.admission_no} {s} | {s.academic_year.name} | "
                f"{Decimal(s.scholarship_percent or 0)}%")

        if not apply_changes:
            self.stdout.write('Dry run only. Re-run with --apply to write.')
            return

        # One transaction for the lot: a half-applied scholarship is worse than a
        # failed one, because the fee screens would then disagree with each other.
        touched = 0
        with transaction.atomic():
            for s in students:
                touched += sync_student_scholarship(s)
        self.stdout.write(self.style.SUCCESS(
            f'Done. {len(students)} student(s) processed, {touched} unpaid line(s) updated.'))