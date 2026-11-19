from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import transaction, models
from apps.payments.models import Payment, PaymentItem
from apps.fees.models import Invoice
from nepali_datetime import date as bs_date

BS_MONTHS = ['Baisakh', 'Jestha', 'Ashadh', 'Shrawan', 'Bhadra', 'Ashwin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra']


class Command(BaseCommand):
    help = 'Reverse payment items for months that are in the future (after current BS month)'

    def add_arguments(self, parser):
        parser.add_argument('--dry-run', action='store_true', help='Show what would be reversed without making changes')
        parser.add_argument('--student-id', type=int, help='Only process a specific student')

    def handle(self, *args, **options):
        dry_run = options['dry_run']
        student_id = options.get('student_id')

        today = bs_date.today()
        current_bs_month_idx = today.month - 1

        current_month_name = BS_MONTHS[current_bs_month_idx]
        self.stdout.write(f'Current BS date: {today}')
        self.stdout.write(f'Current BS month: {current_month_name} (index {current_bs_month_idx})')
        self.stdout.write(f'Future months: {", ".join(BS_MONTHS[current_bs_month_idx + 1:])}')
        self.stdout.write('')

        future_months = set(BS_MONTHS[current_bs_month_idx + 1:])

        items_to_reverse = PaymentItem.objects.filter(month__in=future_months)
        if student_id:
            items_to_reverse = items_to_reverse.filter(payment__student_id=student_id)

        items_to_reverse = items_to_reverse.select_related('payment', 'invoice', 'fee_head', 'payment__student')

        if not items_to_reverse.exists():
            self.stdout.write(self.style.SUCCESS('No future month payment items found. Nothing to reverse.'))
            return

        total_reverse_amount = Decimal('0.00')
        affected_invoices = set()
        affected_payments = set()

        self.stdout.write(f'Found {items_to_reverse.count()} payment items for future months:')
        self.stdout.write('-' * 100)

        for item in items_to_reverse:
            self.stdout.write(
                f'  Payment: {item.payment.payment_no} | '
                f'Student: {item.payment.student} | '
                f'Fee: {item.fee_head.name} | '
                f'Month: {item.month} | '
                f'Amount: Rs. {item.amount}'
            )
            total_reverse_amount += Decimal(item.amount or 0)
            affected_invoices.add(item.invoice_id)
            affected_payments.add(item.payment_id)

        self.stdout.write('-' * 100)
        self.stdout.write(f'Total amount to reverse: Rs. {total_reverse_amount}')
        self.stdout.write(f'Affected invoices: {len(affected_invoices)}')
        self.stdout.write(f'Affected payments: {len(affected_payments)}')
        self.stdout.write('')

        if dry_run:
            self.stdout.write(self.style.WARNING('DRY RUN - No changes made. Remove --dry-run to apply.'))
            return

        confirm = input('Type "yes" to confirm reversal: ')
        if confirm.lower() != 'yes':
            self.stdout.write(self.style.WARNING('Aborted.'))
            return

        with transaction.atomic():
            count = items_to_reverse.count()
            items_to_reverse.delete()

            for inv_id in affected_invoices:
                try:
                    invoice = Invoice.objects.get(id=inv_id)
                    real_paid = PaymentItem.objects.filter(invoice=invoice).aggregate(
                        t=models.Sum('amount')
                    )['t'] or 0
                    invoice.amount_paid = real_paid
                    total = sum(item.amount for item in invoice.items.all())
                    if invoice.amount_paid >= total:
                        invoice.status = 'paid'
                    elif invoice.amount_paid > 0:
                        invoice.status = 'partial'
                    else:
                        invoice.status = 'unpaid'
                    invoice.save()
                except Invoice.DoesNotExist:
                    pass

            for pay_id in affected_payments:
                try:
                    payment = Payment.objects.get(id=pay_id)
                    remaining_items = payment.items.count()
                    if remaining_items == 0:
                        payment_no = payment.payment_no
                        payment.delete()
                        self.stdout.write(f'  Deleted empty payment {payment_no}')
                except Payment.DoesNotExist:
                    pass

        self.stdout.write(self.style.SUCCESS(f'Reversed {count} future month payment items successfully.'))
        self.stdout.write(f'Recalculated {len(affected_invoices)} invoices.')
