"""Put the missing bus fares and hostel charges into the database.

`/fees/invoices/generate/` used to build charges only from FeeStructure, which is
keyed by class. A bus fare and a hostel bed have no per-class figure - two students
in one class ride different routes and sleep in different rooms - so the fee
calculation projected them as due and the collection screen offered them, but
generating an invoice for them produced nothing. The clerk ticked the box and was
told "could not make the bill". This fills in what that bug left unbilled.

What it writes, for every student holding an active transport or hostel allocation:

  - one charge per month, up to and including the current BS month
  - the amount resolved from that student's own allocation, so it matches the
    figure the fee screen quoted
  - nothing already billed (already_billed is skipped, not overwritten)
  - nothing deleted or waived on purpose (a tombstone is a deliberate "do not
    bill this again")

Future months are left alone on purpose: they have not fallen due yet, and
pre-invoicing them would show a family a bill for a month the school has not
reached.

Usage:
  python manage.py backfill_accommodation_fees              # dry run
  python manage.py backfill_accommodation_fees --apply
  python manage.py backfill_accommodation_fees --apply --year 1
  python manage.py backfill_accommodation_fees --apply --student 4282
  python manage.py backfill_accommodation_fees --apply --through Poush
"""
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import transaction

from apps.fees.models import Invoice
from apps.fees.services import (
    accommodation_head_ids_for, get_current_bs_month, next_invoice_no,
    pending_accommodation_items, write_accommodation_items,
)
from apps.students.models import AcademicYear, Student


class Command(BaseCommand):
    help = 'Raise the unbilled transport and hostel charges for a session.'

    def add_arguments(self, parser):
        parser.add_argument('--apply', action='store_true',
                            help='Actually write (default: dry run).')
        parser.add_argument('--year', type=int, default=None,
                            help='Restrict to one academic_year id (default: current).')
        parser.add_argument('--student', type=int, default=None,
                            help='Restrict to one student id.')
        parser.add_argument('--through', default=None,
                            help='Last BS month to bill, e.g. Ashwin '
                                 '(default: the current BS month).')

    def handle(self, *args, **options):
        from apps.fees.accommodation import BS_MONTHS, bs_parts

        year = (AcademicYear.objects.get(id=options['year']) if options['year']
                else AcademicYear.objects.filter(is_current=True).first()
                or AcademicYear.objects.order_by('-id').first())
        if year is None:
            self.stdout.write('No academic year found.')
            return

        through = (options['through'] or get_current_bs_month())
        if through not in BS_MONTHS:
            self.stdout.write(self.style.ERROR(
                f'Unknown BS month {through!r}. Use one of: {", ".join(BS_MONTHS)}'))
            return
        months = BS_MONTHS[:BS_MONTHS.index(through) + 1]

        # The BS year the session bills in, taken from its start date - the same
        # place the projection gets it, so the months line up exactly.
        if not year.start_date:
            self.stdout.write(self.style.ERROR(
                f'{year.name} has no start_date, so its BS year cannot be determined.'))
            return
        bs_year = bs_parts(year.start_date)[0]

        heads = accommodation_head_ids_for(year)
        students = (Student.objects.filter(academic_year=year)
                    .select_related('current_class'))
        if options['student']:
            students = students.filter(id=options['student'])
        students = students.order_by('current_class__order', 'roll_no', 'first_name')

        apply_changes = options['apply']
        self.stdout.write(
            f'{"APPLYING" if apply_changes else "DRY RUN"} — {year.name}, '
            f'months {months[0]}..{through}, {len(heads)} accommodation fee head(s), '
            f'{students.count()} student(s)')

        total_items = 0
        total_amount = Decimal('0.00')
        touched_students = 0

        for student in students.iterator():
            pending, _skipped = pending_accommodation_items(
                student=student, academic_year=year, requested_months=months)
            # A requested month can still come back empty: the student joined the
            # bus in Ashadh, so there is nothing for Baisakh to charge.
            pending = [p for p in pending if p['amount'] > 0]
            if not pending:
                continue

            amount = sum((p['amount'] for p in pending), Decimal('0.00'))
            total_items += len(pending)
            total_amount += amount
            touched_students += 1
            self.stdout.write(
                f"  {student.admission_no} {student} — {len(pending)} charge(s), "
                f"Rs. {amount}")
            for p in pending:
                self.stdout.write(f"      {p['month']:<10} Rs. {p['amount']:>10} "
                                  f"{p['description']}")

            if not apply_changes:
                continue

            with transaction.atomic():
                # One invoice per student per run, so a partial backfill never
                # leaves a student's charges scattered across several.
                invoice = Invoice.objects.create(
                    student=student,
                    academic_year=year,
                    invoice_no=next_invoice_no(),
                    issue_date=year.start_date,
                    due_date=year.end_date or year.start_date,
                    remarks=f'Accommodation backfill ({months[0]}-{through})',
                )
                write_accommodation_items(
                    invoice=invoice, student=student,
                    academic_year=year, pending=pending)

        summary = (f'{touched_students} student(s), {total_items} charge(s), '
                   f'Rs. {total_amount}')
        if not apply_changes:
            self.stdout.write(self.style.WARNING(
                f'Dry run: would write {summary}. Re-run with --apply.'))
        else:
            self.stdout.write(self.style.SUCCESS(f'Done. Wrote {summary}.'))