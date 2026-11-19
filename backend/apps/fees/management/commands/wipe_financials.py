"""Wipe ALL fee financial records for every student and academic year.

Mirrors the "Reset All Sessions" logic on the Fee Collection page, but globally:
payments (+ items, settlements, income rows), advances (+ usages), refunds,
carry-forward dues, invoices (+ items), credit/debit notes, deleted-charge
tombstones and student-ledger entries. Fee heads, structures and accounting
vouchers are left untouched.

Usage:
  python manage.py wipe_financials            # dry run, prints counts only
  python manage.py wipe_financials --apply    # backup to JSON, then delete
"""
import os
from datetime import datetime

from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.fees.models import (
    AdvancePayment, AdvanceUsage, CarryForwardDue, CreditNote, CreditNoteItem,
    DeletedFeeCharge, DebitNote, DebitNoteItem, Invoice, InvoiceItem, Refund,
    RefundPaymentItem, StudentLedger,
)
from apps.income.models import IncomeTransaction
from apps.payments.models import (
    Payment, PaymentCarryForwardSettlement, PaymentItem,
)


BACKUP_LABELS = [
    'fees.AdvancePayment', 'fees.AdvanceUsage', 'fees.CarryForwardDue',
    'fees.CreditNote', 'fees.CreditNoteItem', 'fees.DeletedFeeCharge',
    'fees.DebitNote', 'fees.DebitNoteItem', 'fees.Invoice', 'fees.InvoiceItem',
    'fees.Refund', 'fees.RefundPaymentItem', 'fees.StudentLedger',
    'income.IncomeTransaction', 'payments.Payment',
    'payments.PaymentCarryForwardSettlement', 'payments.PaymentItem',
]


class Command(BaseCommand):
    help = 'Delete ALL fee-related financial records across every session (dry run by default).'

    def add_arguments(self, parser):
        parser.add_argument('--apply', action='store_true',
                            help='Actually delete (default: dry run).')
        parser.add_argument('--backup-dir', default=None,
                            help='Directory for the pre-delete JSON backup.')

    def handle(self, *args, **options):
        apply_changes = options['apply']
        plan = [
            ('advance_usages', AdvanceUsage.objects.all()),
            ('refund_items', RefundPaymentItem.objects.all()),
            ('refunds', Refund.objects.all()),
            ('cf_settlements', PaymentCarryForwardSettlement.objects.all()),
            ('payment_items', PaymentItem.objects.all()),
            ('income_transactions', IncomeTransaction.objects.all()),
            ('payments', Payment.objects.all()),
            ('advances', AdvancePayment.objects.all()),
            ('carry_forward_dues', CarryForwardDue.objects.all()),
            ('deleted_fee_charges', DeletedFeeCharge.objects.all()),
            ('invoice_items', InvoiceItem.objects.all()),
            ('invoices', Invoice.objects.all()),
            ('credit_note_items', CreditNoteItem.objects.all()),
            ('credit_notes', CreditNote.objects.all()),
            ('debit_note_items', DebitNoteItem.objects.all()),
            ('debit_notes', DebitNote.objects.all()),
            ('ledger_entries', StudentLedger.objects.all()),
        ]

        self.stdout.write('Records to wipe:')
        total = 0
        for name, qs in plan:
            count = qs.count()
            total += count
            self.stdout.write(f'  {name:24s} {count}')
        self.stdout.write(f'  {"TOTAL":24s} {total}')

        if not apply_changes:
            self.stdout.write(self.style.WARNING('Dry run — nothing deleted. Pass --apply to delete.'))
            return
        if total == 0:
            self.stdout.write('Nothing to delete.')
            return

        backup_dir = options['backup_dir'] or os.path.join(
            settings.BASE_DIR, 'backups')
        os.makedirs(backup_dir, exist_ok=True)
        backup_path = os.path.join(
            backup_dir, f'financials_wipe_{datetime.now():%Y%m%d_%H%M%S}.json')
        with open(backup_path, 'w', encoding='utf-8') as fh:
            call_command('dumpdata', *BACKUP_LABELS, indent=2, stdout=fh)
        self.stdout.write(f'Backup written to {backup_path}')

        with transaction.atomic():
            for name, qs in plan:
                deleted, _ = qs.delete()
                self.stdout.write(f'  deleted {name}: {deleted}')

        self.stdout.write(self.style.SUCCESS('All financial records deleted.'))
