"""Remove Exam Fee charges generated for months that have no configured exam.

Historical accuracy rule:
  - PAID / partially-paid exam items are NEVER touched.
  - Only fully UNPAID items whose month has no exam in the item's own
    academic session (class-aware) are removed.

Usage:
  python manage.py cleanup_exam_fees            # dry run, prints what would go
  python manage.py cleanup_exam_fees --apply    # actually delete
"""
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.fees.models import Invoice, InvoiceItem
from apps.fees.services import get_exam_months_for_academic_year


class Command(BaseCommand):
    help = 'Delete unpaid Exam Fee charges for months without a configured exam.'

    def add_arguments(self, parser):
        parser.add_argument('--apply', action='store_true',
                            help='Actually delete (default: dry run).')
        parser.add_argument('--year', type=int, default=None,
                            help='Restrict to one academic_year id.')

    def handle(self, *args, **options):
        apply_changes = options['apply']
        qs = InvoiceItem.objects.select_related(
            'invoice', 'invoice__student', 'invoice__student__current_class',
            'invoice__academic_year', 'fee_head',
        ).filter(fee_head__condition='exam')
        if options['year']:
            qs = qs.filter(invoice__academic_year_id=options['year'])

        valid_months_cache = {}
        candidates = []
        for item in qs.iterator():
            student = item.invoice.student
            year = item.invoice.academic_year
            key = (year.id, student.current_class_id)
            if key not in valid_months_cache:
                valid_months_cache[key] = set(get_exam_months_for_academic_year(
                    year, class_room=student.current_class))
            if (item.month or '') in valid_months_cache[key]:
                continue
            # Respect the fee structure's configured collection months too.
            if item.fee_head.collection_months:
                if (item.month or '') in {m.strip() for m in item.fee_head.collection_months.split(',') if m.strip()}:
                    continue
            if (item.amount_paid or 0) > 0:
                # historical record -> preserve
                continue
            candidates.append(item)

        if not candidates:
            self.stdout.write('Nothing to clean: no stray unpaid exam fees found.')
            return

        self.stdout.write(f'{"DRY RUN" if not apply_changes else "APPLYING"} — {len(candidates)} unpaid exam charge(s) outside configured exam months:')
        affected_invoice_ids = set()
        for item in candidates:
            inv = item.invoice
            self.stdout.write(
                f"  {inv.invoice_no} | {inv.student.admission_no} {inv.student} | "
                f"{item.fee_head.name} | month={item.month or '-'} | amount={item.amount}"
            )
            affected_invoice_ids.add(inv.id)

        if not apply_changes:
            self.stdout.write('Dry run only. Re-run with --apply to delete.')
            return

        with transaction.atomic():
            deleted = 0
            for item in candidates:
                invoice_id = item.invoice_id
                item.delete()
                deleted += 1
                from apps.fees.services import refresh_invoice_status
                invoice = Invoice.objects.get(id=invoice_id)
                refresh_invoice_status(invoice)
            # drop invoices left with no items at all (never paid)
            empty_invoices = Invoice.objects.filter(id__in=affected_invoice_ids, items__isnull=True)
            for inv in empty_invoices:
                if (inv.amount_paid or 0) == 0 and inv.status == 'unpaid':
                    self.stdout.write(f'  removing empty invoice {inv.invoice_no}')
                    inv.delete()
        self.stdout.write(self.style.SUCCESS(f'Deleted {deleted} stray exam fee line(s).'))
