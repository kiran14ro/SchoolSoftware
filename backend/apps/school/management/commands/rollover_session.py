"""Copy a session's setup tables into another session.

Examples::

    python manage.py rollover_session --from 3 --to 4
    python manage.py rollover_session --to 4            # previous session found
    python manage.py rollover_session --to 4 --dry-run  # count only
"""
from django.core.management.base import BaseCommand, CommandError

from apps.school.session_rollover import previous_session, rollover_session
from apps.students.models import AcademicYear


class Command(BaseCommand):
    help = 'Carry fee/CAS/payroll/transport configuration into a new academic session.'

    def add_arguments(self, parser):
        parser.add_argument('--from', dest='source', type=int,
                            help='Source academic year id (default: the session before --to)')
        parser.add_argument('--to', dest='target', type=int,
                            help='Target academic year id (default: the current session)')
        parser.add_argument('--dry-run', action='store_true',
                            help='Show what would be created without saving')

    def handle(self, *args, **options):
        target = AcademicYear.objects.filter(pk=options.get('target')).first()
        if target is None:
            if options.get('target'):
                raise CommandError('Target academic year not found.')
            target = (AcademicYear.objects.filter(is_current=True).first()
                      or AcademicYear.objects.order_by('-start_date').first())
        if target is None:
            raise CommandError('No academic year exists yet.')

        if options.get('source'):
            source = AcademicYear.objects.filter(pk=options['source']).first()
            if source is None:
                raise CommandError('Source academic year not found.')
        else:
            source = previous_session(target)
        if source is None:
            raise CommandError(f'No earlier session to copy into {target.name}.')

        summary = rollover_session(source, target, dry_run=options['dry_run'])
        verb = 'Would create' if options['dry_run'] else 'Created'
        self.stdout.write(f'{verb} rows from {source.name} -> {target.name}:')
        total = 0
        for label, count in summary.items():
            total += count
            self.stdout.write(f'  {label:34} {count}')
        self.stdout.write(self.style.SUCCESS(f'Total: {total}'))
