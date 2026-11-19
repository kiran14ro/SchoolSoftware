"""Seed a complete CAS (Continuous Assessment) demo dataset.

Idempotent: re-running reuses terms, rubric levels, indicators and batches and
only fills in what is missing. Marks/remedials for score==1 are generated with
a fixed random seed so the result is reproducible.

Usage:
    python manage.py seed_cas                    # current academic year
    python manage.py seed_cas --academic-year 3
    python manage.py seed_cas --no-results       # setup only, no marks
"""
from django.core.management.base import BaseCommand

from apps.cas.services import seed_cas_data
from apps.students.models import AcademicYear


class Command(BaseCommand):
    help = 'Seed CAS terms, rubric, indicators, frameworks, batches and marks.'

    def add_arguments(self, parser):
        parser.add_argument('--academic-year', type=int, dest='academic_year')
        parser.add_argument('--no-results', action='store_true',
                            help='Only create setup data (no batches/marks/remedials).')

    def handle(self, *args, **options):
        ay = None
        if options['academic_year']:
            ay = AcademicYear.objects.filter(pk=options['academic_year']).first()
            if not ay:
                self.stderr.write(self.style.ERROR(
                    f'Academic year {options["academic_year"]} does not exist.'))
                return
        if not ay:
            ay = AcademicYear.objects.filter(is_current=True).first()
        if not ay:
            self.stderr.write(self.style.ERROR('No academic year found.'))
            return

        self.stdout.write(f'Seeding CAS for {ay.name} ...')
        summary = seed_cas_data(ay, with_results=not options['no_results'])
        for key, value in summary.items():
            self.stdout.write(f'  {key:<12} {value}')
        self.stdout.write(self.style.SUCCESS('CAS demo data ready.'))
