import re

from django.db import models
from django.conf import settings

GATEWAY_CHOICES = [
    ('esewa', 'eSewa'),
    ('khalti', 'Khalti'),
    ('fonepay', 'FonePay'),
    ('ime_pay', 'IME Pay'),
    ('connect_ips', 'ConnectIPS'),
    ('prabhu_pay', 'PrabhuPay'),
    ('qr', 'QR Payment'),
]


class NumberCounter(models.Model):
    name = models.CharField(max_length=80, unique=True)
    value = models.IntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'number_counters'

    def __str__(self):
        return f"{self.name}: {self.value}"


class PaymentGatewayConfig(models.Model):
    gateway = models.CharField(max_length=20, choices=GATEWAY_CHOICES, unique=True)
    merchant_id = models.CharField(max_length=100, blank=True, help_text='Merchant/Service ID')
    merchant_code = models.CharField(max_length=100, blank=True)
    api_key = models.CharField(max_length=200, blank=True)
    secret_key = models.CharField(max_length=200, blank=True)
    username = models.CharField(max_length=100, blank=True)
    password = models.CharField(max_length=100, blank=True)
    is_active = models.BooleanField(default=False)
    is_test_mode = models.BooleanField(default=True)
    commission_pct = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    sort_order = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'payment_gateway_configs'
        ordering = ['sort_order']

    def __str__(self):
        return f"{self.get_gateway_display()} - {'Active' if self.is_active else 'Inactive'}"


class OnlinePaymentTransaction(models.Model):
    TRANSACTION_STATUS = [
        ('pending', 'Pending'),
        ('success', 'Success'),
        ('failed', 'Failed'),
        ('cancelled', 'Cancelled'),
        ('refunded', 'Refunded'),
    ]

    gateway = models.CharField(max_length=20, choices=GATEWAY_CHOICES)
    transaction_id = models.CharField(max_length=100, unique=True, help_text='Gateway transaction ID')
    reference_id = models.CharField(max_length=100, blank=True, help_text='Our internal reference')
    student = models.ForeignKey('students.Student', on_delete=models.CASCADE, null=True, blank=True, related_name='online_payments')
    invoice = models.ForeignKey('fees.Invoice', on_delete=models.SET_NULL, null=True, blank=True, related_name='online_payments')
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    commission = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    net_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    status = models.CharField(max_length=20, choices=TRANSACTION_STATUS, default='pending')
    request_data = models.JSONField(default=dict, blank=True)
    response_data = models.JSONField(default=dict, blank=True)
    verified_at = models.DateTimeField(null=True, blank=True)
    remarks = models.TextField(blank=True)
    ip_address = models.GenericIPAddressField(blank=True, null=True)
    user_agent = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'online_payment_transactions'
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.get_gateway_display()} - {self.transaction_id} - {self.status}"


class Payment(models.Model):
    MODE_CHOICES = [
        ('cash', 'Cash'),
        ('bank', 'Bank Transfer'),
        ('cheque', 'Cheque'),
        ('esewa', 'eSewa'),
        ('khalti', 'Khalti'),
        ('fonepay', 'FonePay'),
        ('ime_pay', 'IME Pay'),
        ('connect_ips', 'ConnectIPS'),
        ('prabhu_pay', 'PrabhuPay'),
        ('qr', 'QR Payment'),
        ('other', 'Other'),
    ]
    STATUS_CHOICES = [
        ('Active', 'Active'),
        ('Reversed', 'Reversed'),
    ]

    payment_no = models.CharField(max_length=30, unique=True)
    receipt_no = models.CharField(max_length=30, blank=True, default='', unique=True,
                                  help_text='Receipt number in format receipt-pay-000001')
    student = models.ForeignKey('students.Student', on_delete=models.CASCADE, related_name='payments')
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.PROTECT, related_name='payments')
    date = models.DateField()
    date_bs = models.CharField(max_length=20, blank=True)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    payment_mode = models.CharField(max_length=20, choices=MODE_CHOICES, default='cash')
    transaction_id = models.CharField(max_length=80, blank=True)
    discount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    discount_pct = models.DecimalField(max_digits=5, decimal_places=2, default=0,
        help_text='Cashier percentage-discount input for this payment (0-100). Authoritative amounts are recomputed server-side.')
    discount_fixed = models.DecimalField(max_digits=10, decimal_places=2, default=0,
        help_text='Cashier fixed-discount input for this payment. Authoritative amounts are recomputed server-side.')
    fine = models.DecimalField(max_digits=10, decimal_places=2, default=0,
        help_text='Portion of this payment applied to fines.')
    advance = models.DecimalField(max_digits=10, decimal_places=2, default=0,
        help_text='Portion of this payment left over and recorded as student advance.')
    advance_consumed = models.DecimalField(max_digits=10, decimal_places=2, default=0,
        help_text='Prior advance balance consumed (applied to dues) by this payment.')
    idempotency_key = models.CharField(max_length=64, unique=True, null=True, blank=True, default=None,
        help_text='Client-generated key to prevent duplicate payment submission.')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='Active')
    is_reversed = models.BooleanField(default=False)
    reversed_at = models.DateTimeField(null=True, blank=True)
    reversed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='reversed_payments')
    reversal_remarks = models.CharField(max_length=200, blank=True)
    hidden = models.BooleanField(default=False,
        help_text='Soft-delete: hidden from UI after a refund. Payment data preserved for audit.')
    remarks = models.CharField(max_length=200, blank=True)
    received_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'payments'
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.payment_no} - {self.student} - Rs. {self.amount}"

    def save(self, *args, **kwargs):
        from .services import next_payment_no, next_receipt_no
        if not self.payment_no:
            self.payment_no = next_payment_no()
        if not self.receipt_no and self.academic_year_id:
            self.receipt_no = next_receipt_no(self.academic_year)
        super().save(*args, **kwargs)

    def _generate_receipt_no(self):
        from apps.school.models import SchoolProfile
        from django.db.models import Max
        settings_obj = SchoolProfile.objects.first()
        strategy = settings_obj.receipt_numbering if settings_obj else 'session'
        if strategy == 'session':
            # Sessions are named `2083/2084` or `2081-2082`, so the leading year
            # has to be read past either separator. Splitting on '/' alone left
            # the whole `2081-2082` in the number, producing receipt references
            # like `2081-2082-0001` whose sequence counter could not be parsed
            # back out again.
            name = (self.academic_year.name or '') if self.academic_year else ''
            year_name = re.split(r'[/-]', name.strip())[0].strip() if name else ''
            year_name = year_name or '0000'
            last_receipt = Payment.objects.filter(
                academic_year=self.academic_year,
                receipt_no__startswith=f'{year_name}-'
            ).aggregate(Max('receipt_no'))['receipt_no__max']
            if last_receipt:
                try:
                    seq = int(last_receipt.split('-')[1]) + 1
                except (IndexError, ValueError):
                    seq = 1
            else:
                seq = 1
            return f"{year_name}-{seq:06d}"
        else:
            last_receipt = Payment.objects.exclude(receipt_no='').aggregate(Max('receipt_no'))['receipt_no__max']
            if last_receipt:
                try:
                    no = last_receipt
                    if no.startswith('receipt-pay-'):
                        seq = int(no.replace('receipt-pay-', '')) + 1
                    elif no.startswith('PAY-'):
                        seq = int(no.replace('PAY-', '')) + 1
                    else:
                        seq = int(last_receipt) + 1
                except ValueError:
                    seq = 1
            else:
                seq = 1
            return f"receipt-pay-{seq:06d}"


class PaymentItem(models.Model):
    payment = models.ForeignKey(Payment, on_delete=models.CASCADE, related_name='items')
    invoice = models.ForeignKey('fees.Invoice', on_delete=models.PROTECT, related_name='payment_items')
    fee_head = models.ForeignKey('fees.FeeHead', on_delete=models.PROTECT, related_name='payment_items')
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    discount = models.DecimalField(max_digits=10, decimal_places=2, default=0,
        help_text='Discount portion applied within this payment for this line.')
    discount_type = models.CharField(max_length=12, choices=[
        ('none', 'No Discount'), ('fixed', 'Fixed Amount'),
        ('percentage', 'Percentage'), ('mixed', 'Mixed'),
    ], default='fixed',
        help_text='Basis of this payment\'s discount share on this line (snapshot for receipts).')
    discount_value = models.DecimalField(max_digits=10, decimal_places=2, default=0,
        help_text='Rate (for percentage) or share basis. Discount holds the authoritative amount.')
    fine = models.DecimalField(max_digits=10, decimal_places=2, default=0,
        help_text='Fine portion applied within this payment for this line.')
    fine_added = models.DecimalField(max_digits=10, decimal_places=2, default=0,
        help_text='Full fine amount this payment added to the invoice line (may exceed the cash-covered fine portion above). Fully removed if the payment is reversed.')
    month = models.CharField(max_length=20, blank=True)
    # Immutable per-payment snapshots: the exact numbers this receipt was
    # built from. Never mutated afterwards (not even by later payments or
    # reversal), so historical receipts stay mathematically consistent.
    gross_amount = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True,
        help_text='InvoiceItem.amount (gross) at payment time.')
    net_payable = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True,
        help_text='gross - discount + fine at payment time.')
    paid_before = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True,
        help_text='InvoiceItem.amount_paid before this payment.')
    due_after = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True,
        help_text='Remaining due on the line right after this payment.')
    advance_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0,
        help_text='Portion of this line settled from prior advance balance (non-cash).')
    line_fine = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True,
        help_text="TOTAL fine on the invoice line at payment time. Needed separately "
                  "from `fine`, which is only the part of it this payment covered "
                  "in cash - a line whose fine predates the payment has fine=0 here "
                  "while line_fine is non-zero.")
    line_discount = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True,
        help_text='TOTAL discount on the invoice line at payment time, as distinct '
                  "from this payment's share of it.")
    benefit_type = models.CharField(max_length=20, default='', blank=True,
        help_text='Benefit code in force on the line at payment time (snapshot). '
                  'Empty on rows recorded before this column existed.')
    benefit_label = models.CharField(max_length=60, default='', blank=True,
        help_text='Benefit wording at payment time (snapshot).')
    fine_waived = models.DecimalField(max_digits=10, decimal_places=2,
        null=True, blank=True,
        help_text='Fine the school had agreed not to collect, at payment time. '
                  'Null on older rows, which is why the receipt falls back to the '
                  'live invoice line for those.')

    class Meta:
        db_table = 'payment_items'

    def __str__(self):
        return f"{self.fee_head.name}: {self.amount}"


class PaymentCarryForwardSettlement(models.Model):
    """Tracks exactly which carry-forward dues a payment settled, so that
    deleting/reversing the payment can reverse the exact amount."""
    payment = models.ForeignKey(Payment, on_delete=models.CASCADE, related_name='cf_settlements')
    carry_forward_due = models.ForeignKey(
        'fees.CarryForwardDue', on_delete=models.PROTECT, related_name='payment_settlements'
    )
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    due_before = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True,
        help_text='Carry-forward remaining due before this payment.')
    due_after = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True,
        help_text='Carry-forward remaining due right after this payment.')
    advance_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0,
        help_text='Portion of this settlement funded from prior advance balance.')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'payment_cf_settlements'

    def __str__(self):
        return f"{self.payment}: {self.amount}"
