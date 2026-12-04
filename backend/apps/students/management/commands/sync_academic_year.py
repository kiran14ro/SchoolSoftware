"""Align students, teachers and bills with the running academic year.

Usage:
  python manage.py sync_academic_year              # use the current session
  python manage.py sync_academic_year --year 4     # force a session id
  python manage.py sync_academic_year --no-reassign        # keep student year
  python manage.py sync_academic_year --no-invoices        # skip billing
"""

from django.core.management.base import BaseCommand

from apps.students.models import AcademicYear
from apps.students.year_sync import get_current_academic_year, sync_academic_year


class Command(BaseCommand):
    help = 'Sync students, teachers and fee invoices with the current academic year'

    def add_arguments(self, parser):
        parser.add_argument('--year', type=int, help='AcademicYear id (default: current session)')
        parser.add_argument('--no-reassign', action='store_true', help="Keep students on their existing session")
        parser.add_argument('--no-invoices', action='store_true', help='Do not raise bills for students without any')

    def handle(self, *args, **options):
        year = None
        if options.get('year'):
            year = AcademicYear.objects.get(pk=options['year'])
        else:
            year = get_current_academic_year()
        if year is None:
            self.stdout.write(self.style.ERROR('No academic year found.'))
            return
        summary = sync_academic_year(
            year,
            reassign_students=not options.get('no_reassign'),
            generate_invoices=not options.get('no_invoices'),
        )
        self.stdout.write(self.style.SUCCESS(
            f"Synced {summary['year']}: "
            f"{summary['students']} students moved, "
            f"{summary['records']} academic records created, "
            f"{summary['teachers']} teacher links stamped, "
            f"{summary['invoices']} invoices raised."
        ))
