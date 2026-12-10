from django.core.validators import MinValueValidator
from decimal import Decimal
from django.db import models
from django.conf import settings
from django.utils import timezone

# The benefit taxonomy lives in money.py beside the discount constants it sits
# next to, because it is part of how a rupee is described rather than stored.
# Imported here so a model's choices= and a receipt's grouping read the same
# list - two copies of these would drift.
from .money import BENEFIT_PLAIN, BENEFIT_TYPE_CHOICES



PAYMENT_MODES = [
    ('Cash', 'Cash'),
    ('Cheque', 'Cheque'),
    ('Bank', 'Bank Transfer'),
    ('eSewa', 'eSewa'),
    ('Khalti', 'Khalti'),
    ('IME Pay', 'IME Pay'),
    ('ConnectIPS', 'ConnectIPS'),
    ('FonePay', 'FonePay'),
    ('PrabhuPay', 'PrabhuPay'),
]

NEPAL_MONTHS = [
    ('Baisakh', 'Baisakh'), ('Jestha', 'Jestha'), ('Ashadh', 'Ashadh'),
    ('Shrawan', 'Shrawan'), ('Bhadra', 'Bhadra'), ('Ashwin', 'Ashwin'),
    ('Kartik', 'Kartik'), ('Mangsir', 'Mangsir'), ('Poush', 'Poush'),
    ('Magh', 'Magh'), ('Falgun', 'Falgun'), ('Chaitra', 'Chaitra'),
]


class FeeCategory(models.Model):
    name = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name_plural = 'Fee Categories'
        ordering = ['name']

    def __str__(self):
        return self.name


class FeeHead(models.Model):
    FREQUENCY_CHOICES = [
        ('monthly', 'Monthly (12x/year)'),
        ('quarterly', 'Quarterly (4x/year)'),
        ('half_yearly', 'Half Yearly (2x/year)'),
        ('one_time', 'One Time (1x/year)'),
    ]
    name = models.CharField(max_length=80)
    code = models.CharField(max_length=20, unique=True)
    condition = models.CharField(max_length=20, choices=[
        ('monthly', 'Monthly'), ('one_time', 'One Time'), ('exam', 'Exam Fee'),
        ('transport', 'Transport'), ('computer_lab', 'Computer Lab'),
        ('library', 'Library'), ('late_fee', 'Late Fee Fine'),
        ('hostel', 'Hostel'),
    ], default='monthly')
    frequency = models.CharField(max_length=20, choices=FREQUENCY_CHOICES, default='monthly')
    collection_months = models.CharField(max_length=200, blank=True, default='',
        help_text='Comma-separated BS month names when this fee is collected. Empty = all 12 months.')
    is_active = models.BooleanField(default=True)
    order = models.IntegerField(default=0)
    fee_category = models.ForeignKey(FeeCategory, on_delete=models.SET_NULL, null=True, blank=True, related_name='fee_heads')
    income_account = models.ForeignKey(
        'accounting.ChartOfAccount', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='fee_heads',
        help_text='Income ledger account credited when this fee head is collected'
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'fee_heads'
        ordering = ['order', 'name']

    def __str__(self):
        return f"{self.name} ({self.code})"

    def get_collection_months(self):
        if self.collection_months and self.collection_months.strip():
            return [m.strip() for m in self.collection_months.split(',') if m.strip()]
        return [m[0] for m in NEPAL_MONTHS]


class Invoice(models.Model):
    student = models.ForeignKey('students.Student', on_delete=models.CASCADE, related_name='invoices')
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.PROTECT, related_name='invoices')
    invoice_no = models.CharField(max_length=30, unique=True)
    issue_date = models.DateField()
    issue_date_bs = models.CharField(max_length=20, blank=True)
    due_date = models.DateField()
    due_date_bs = models.CharField(max_length=20, blank=True)
    status = models.CharField(max_length=10, choices=[
        ('unpaid', 'Unpaid'), ('partial', 'Partially Paid'),
        ('paid', 'Paid'), ('overdue', 'Overdue'),
    ], default='unpaid')
    is_paid = models.BooleanField(default=False)
    paid_date = models.DateField(blank=True, null=True)
    paid_date_bs = models.CharField(max_length=20, blank=True)
    payment_mode = models.CharField(max_length=20, choices=PAYMENT_MODES, blank=True)
    transaction_id = models.CharField(max_length=80, blank=True)
    discount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    fine = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    vat = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    amount_paid = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    previous_due = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    receipt_no = models.CharField(max_length=30, blank=True)
    remarks = models.CharField(max_length=200, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'invoices'
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.invoice_no} - {self.student}"

    @property
    def total_amount(self):
        return sum(item.amount for item in self.items.all())

    @property
    def net_amount(self):
        """Net payable = gross - discount + fine - fine_waived across all items.

        The four terms are kept apart rather than summed into one because a
        receipt has to say what each was for: a family is owed an honest
        breakdown of a waiver, not a single reduced number.
        """
        from decimal import Decimal
        gross = sum((item.amount for item in self.items.all()), Decimal('0.00'))
        discount = sum((item.discount or Decimal('0') for item in self.items.all()), Decimal('0.00'))
        fine = sum((item.fine or Decimal('0') for item in self.items.all()), Decimal('0.00'))
        fine_waived = sum((item.fine_waived or Decimal('0') for item in self.items.all()), Decimal('0.00'))
        return gross - discount + fine - fine_waived

    @property
    def balance(self):
        """Remaining due = net payable - amount paid."""
        from decimal import Decimal
        return max(self.net_amount - (self.amount_paid or Decimal('0.00')), Decimal('0.00'))


class InvoiceItem(models.Model):
    invoice = models.ForeignKey(Invoice, on_delete=models.CASCADE, related_name='items')
    fee_head = models.ForeignKey(FeeHead, on_delete=models.PROTECT, related_name='invoice_items')
    amount = models.DecimalField(max_digits=10, decimal_places=2, help_text='Gross/historical billed amount (snapshot at invoice generation)')
    amount_paid = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    discount = models.DecimalField(max_digits=10, decimal_places=2, default=0,
        help_text='Discount applied to this line. Reduces net receivable.')
    discount_type = models.CharField(max_length=12, choices=[
        ('none', 'No Discount'), ('fixed', 'Fixed Amount'),
        ('percentage', 'Percentage'), ('mixed', 'Mixed'),
    ], default='fixed',
        help_text='Basis of the discount currently on this line (snapshot). Percentage lines keep the rate in discount_value so old receipts never change when configuration changes.')
    discount_value = models.DecimalField(max_digits=10, decimal_places=2, default=0,
        help_text='Rate (for percentage) or fixed amount basis of discount. Display only; discount holds the authoritative amount.')
    benefit_type = models.CharField(
        max_length=20, choices=BENEFIT_TYPE_CHOICES, default=BENEFIT_PLAIN,
        help_text='WHY this line was reduced - scholarship, sibling discount, '
                  'waiver and so on. Snapshot at invoice time, so a receipt still '
                  'reads correctly years after the benefit is withdrawn.')
    benefit_label = models.CharField(
        max_length=60, blank=True,
        help_text='The specific benefit, e.g. "Merit Based". Shown beside the type.')
    fine = models.DecimalField(max_digits=10, decimal_places=2, default=0,
        help_text='Fine/late fee applied to this line. Increases net receivable.')
    fine_waived = models.DecimalField(
        max_digits=10, decimal_places=2, default=0,
        help_text='Portion of the fine the school agreed not to collect. Reduces '
                  'net receivable, but is kept apart from discount so a receipt '
                  'never presents a waived fine as a fee concession.')
    month = models.CharField(max_length=20, blank=True)
    description = models.CharField(max_length=200, blank=True)

    class Meta:
        db_table = 'invoice_items'

    def __str__(self):
        return f"{self.fee_head} - {self.amount}"

    @property
    def net_amount(self):
        return ((self.amount or 0) - (self.discount or 0)
                + (self.fine or 0) - (self.fine_waived or 0))

    @property
    def balance(self):
        net = self.net_amount
        paid = self.amount_paid or 0
        return max(net - paid, 0) if net > paid else 0


class Refund(models.Model):
    invoice = models.ForeignKey(Invoice, on_delete=models.CASCADE, related_name='refunds')
    payment = models.ForeignKey(
        'payments.Payment', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='refunds',
        help_text='Original payment this refund reverses (when known).'
    )
    refund_no = models.CharField(
        max_length=30, unique=True, null=True, blank=True,
        help_text='Unique refund reference (e.g. REFUND-000001).'
    )
    fee_head = models.ForeignKey(
        FeeHead, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='refunds',
        help_text='Optional fee head this refund was restricted to.'
    )
    refunded_items = models.JSONField(default=list, blank=True,
        help_text='Snapshot of deleted invoice items so they can be restored if this refund is voided.')
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    reason = models.CharField(max_length=200)
    refund_mode = models.CharField(max_length=20, choices=PAYMENT_MODES, default='Cash')
    date = models.DateField()
    date_bs = models.CharField(max_length=20, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'refunds'
        ordering = ['-created_at']

    def __str__(self):
        return f"Refund {self.refund_no or self.pk} - Rs. {self.amount} for {self.invoice}"


class RefundPaymentItem(models.Model):
    refund = models.ForeignKey(Refund, on_delete=models.CASCADE, related_name='payment_items')
    payment = models.ForeignKey(
        'payments.Payment', on_delete=models.CASCADE, related_name='refund_payment_items'
    )
    amount = models.DecimalField(max_digits=10, decimal_places=2,
        help_text='Portion of this refund drawn from the original payment.')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'refund_payment_items'
        unique_together = ['refund', 'payment']

    def __str__(self):
        return f"Refund {self.refund_id} <- Payment {self.payment_id} Rs. {self.amount}"


class Expense(models.Model):
    title = models.CharField(max_length=200)
    category = models.CharField(max_length=20, choices=[
        ('Salary', 'Teacher/Staff Salary'), ('Stationery', 'Stationery'),
        ('Maintenance', 'Maintenance / Repair'), ('Electricity', 'Electricity / Water'),
        ('Transport', 'Vehicle Fuel / Maintenance'), ('Event', 'Event / Function'),
        ('Furniture', 'Furniture / Equipment'), ('Other', 'Other'),
    ])
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    date = models.DateField()
    date_bs = models.CharField(max_length=20, blank=True)
    paid_to = models.CharField(max_length=120, blank=True)
    payment_mode = models.CharField(max_length=20, choices=PAYMENT_MODES, default='Cash')
    bill_no = models.CharField(max_length=50, blank=True)
    remarks = models.CharField(max_length=200, blank=True)
    receipt = models.FileField(upload_to='expenses/receipts/', blank=True, null=True)
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.SET_NULL, null=True, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'expenses'
        ordering = ['-date']

    def __str__(self):
        return f"{self.title} - Rs. {self.amount}"


class StudentFeeSetup(models.Model):
    student = models.ForeignKey('students.Student', on_delete=models.CASCADE, related_name='fee_setups')
    fee_head = models.ForeignKey(FeeHead, on_delete=models.CASCADE)
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE)
    rate = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    discount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    discount_pct = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    student_rate = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    benefit_type = models.CharField(
        max_length=20, choices=BENEFIT_TYPE_CHOICES, default=BENEFIT_PLAIN,
        help_text='What kind of benefit this is. Scoped to THIS fee head, which '
                  'is what makes "10% on tuition only" possible without touching '
                  'transport or hostel.')
    benefit_label = models.CharField(
        max_length=60, blank=True,
        help_text='The specific benefit, e.g. "Sibling Discount (2nd child)".')
    requires_approval = models.BooleanField(
        default=False,
        help_text='While pending, this must not reach the fee calculation. A '
                  'concession nobody signed off is not a concession.')
    scholarship = models.CharField(
        max_length=20, blank=True,
        help_text='Legacy marker: non-empty means this row came from a '
                  'Scholarship record. Kept because existing code identifies '
                  'scholarship rows by it; prefer benefit_type for new work.')
    remarks = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'student_fee_setups'
        ordering = ['fee_head__name']
        unique_together = ['student', 'fee_head', 'academic_year']
        indexes = [
            models.Index(fields=['academic_year', 'benefit_type'],
                         name='idx_setup_year_benefit'),
        ]

    def __str__(self):
        return f"{self.student} - {self.fee_head}"

    @property
    def has_benefit(self):
        return bool(self.discount_pct or self.discount)


class AdvancePayment(models.Model):
    student = models.ForeignKey('students.Student', on_delete=models.CASCADE, related_name='advance_payments')
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE)
    date = models.DateField()
    date_bs = models.CharField(max_length=20, blank=True)
    advance_month = models.CharField(max_length=20, blank=True)
    payment_method = models.CharField(max_length=20, default='Cash')
    total_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    amount_used = models.DecimalField(max_digits=10, decimal_places=2, default=0,
        help_text='How much of this advance has been consumed (applied to dues) by later payments.')
    payment = models.ForeignKey(
        'payments.Payment', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='advance_records',
        help_text='Payment that created this advance (when collected through a fee payment).'
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'advance_payments'
        ordering = ['-date']

    def __str__(self):
        return f"Advance {self.student} - Rs. {self.total_amount}"


class AdvanceUsage(models.Model):
    """Audit trail: which payment consumed how much of which advance.

    Needed so payment reversal can restore the exact advance balances
    (amount_used) instead of guessing.
    """
    payment = models.ForeignKey(
        'payments.Payment', on_delete=models.CASCADE, related_name='advance_usages',
    )
    advance = models.ForeignKey(
        AdvancePayment, on_delete=models.PROTECT, related_name='usages',
    )
    amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'advance_usages'

    def __str__(self):
        return f"{self.payment} consumed Rs. {self.amount} of advance {self.advance_id}"


class AdvancePaymentItem(models.Model):
    advance = models.ForeignKey(AdvancePayment, on_delete=models.CASCADE, related_name='items')
    fee_head = models.ForeignKey(FeeHead, on_delete=models.PROTECT)
    rate = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)

    class Meta:
        db_table = 'advance_payment_items'

    def __str__(self):
        return f"{self.fee_head} - {self.amount}"


class DebitNote(models.Model):
    student = models.ForeignKey('students.Student', on_delete=models.CASCADE, related_name='debit_notes')
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE)
    date = models.DateField()
    date_bs = models.CharField(max_length=20, blank=True)
    total_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'debit_notes'
        ordering = ['-date']

    def __str__(self):
        return f"Debit Note {self.student} - Rs. {self.total_amount}"


class DebitNoteItem(models.Model):
    debit_note = models.ForeignKey(DebitNote, on_delete=models.CASCADE, related_name='items')
    fee_head = models.ForeignKey(FeeHead, on_delete=models.PROTECT)
    rate = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    reason = models.CharField(max_length=200, blank=True)
    remarks = models.CharField(max_length=200, blank=True)

    class Meta:
        db_table = 'debit_note_items'

    def __str__(self):
        return f"{self.fee_head} - {self.amount}"


class CreditNote(models.Model):
    student = models.ForeignKey('students.Student', on_delete=models.CASCADE, related_name='credit_notes')
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE)
    date = models.DateField()
    date_bs = models.CharField(max_length=20, blank=True)
    total_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'credit_notes'
        ordering = ['-date']

    def __str__(self):
        return f"Credit Note {self.student} - Rs. {self.total_amount}"


class CreditNoteItem(models.Model):
    credit_note = models.ForeignKey(CreditNote, on_delete=models.CASCADE, related_name='items')
    fee_head = models.ForeignKey(FeeHead, on_delete=models.PROTECT)
    rate = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    reason = models.CharField(max_length=200, blank=True)
    remarks = models.CharField(max_length=200, blank=True)

    class Meta:
        db_table = 'credit_note_items'

    def __str__(self):
        return f"{self.fee_head} - {self.amount}"


class Discount(models.Model):
    name = models.CharField(max_length=200)
    discount_type = models.CharField(max_length=20, choices=[
        ('percentage', 'Percentage'), ('fixed', 'Fixed Amount'),
    ], default='percentage')
    value = models.DecimalField(max_digits=10, decimal_places=2)
    is_active = models.BooleanField(default=True)
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class Fine(models.Model):
    name = models.CharField(max_length=200)
    fine_type = models.CharField(max_length=20, choices=[
        ('daily', 'Daily'), ('weekly', 'Weekly'),
        ('monthly', 'Monthly'), ('fixed', 'Fixed'),
    ], default='daily')
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    is_active = models.BooleanField(default=True)
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class StudentLedger(models.Model):
    student = models.ForeignKey('students.Student', on_delete=models.CASCADE, related_name='fee_ledger')
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE)
    transaction_type = models.CharField(max_length=20, choices=[
        ('invoice', 'Invoice'), ('payment', 'Payment'), ('refund', 'Refund'),
        ('discount', 'Discount'), ('fine', 'Fine'), ('advance', 'Advance'),
        ('payment_reversal', 'Payment Reversal'), ('opening', 'Opening Balance'),
    ])
    ref_no = models.CharField(max_length=50, blank=True)
    date = models.DateField()
    date_bs = models.CharField(max_length=20, blank=True)
    description = models.CharField(max_length=200, blank=True)
    debit = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    credit = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    balance = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    invoice = models.ForeignKey(Invoice, on_delete=models.SET_NULL, null=True, blank=True)
    payment = models.ForeignKey('payments.Payment', on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'student_ledger'
        ordering = ['-date', '-created_at']

    def __str__(self):
        return f"{self.student} - {self.transaction_type} - Rs. {self.debit}/{self.credit}"


class FeeStructure(models.Model):
    class_room = models.ForeignKey('students.ClassRoom', on_delete=models.CASCADE, related_name='fee_structures')
    fee_head = models.ForeignKey(FeeHead, on_delete=models.CASCADE, related_name='structures')
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE, related_name='fee_structures')
    amount = models.DecimalField(
        max_digits=10, decimal_places=2, default=0,
        validators=[MinValueValidator(Decimal('0'))],
        help_text='What this head costs this class this session. A negative amount is '
                  'not a cheaper fee - a concession belongs on the student, where it is '
                  'recorded separately and shown on the receipt.')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'fee_structures'
        ordering = ['class_room', 'fee_head']
        unique_together = ['class_room', 'fee_head', 'academic_year']

    def __str__(self):
        return f"{self.class_room} - {self.fee_head}: Rs. {self.amount}"


class DeletedFeeCharge(models.Model):
    """Tombstone for a deliberately deleted/waived charge.

    Deleting an UNPAID billed charge (or waiving an unbilled projection)
    must NOT resurface as a fresh virtual projection on the next fee
    calculation — otherwise "deleted" fees keep coming back and can even be
    auto-selected for payment. The tombstone records exactly WHAT was
    deleted (head + month + session) so the engine, invoice generation and
    every report consistently exclude it until explicitly restored.
    """
    student = models.ForeignKey('students.Student', on_delete=models.CASCADE, related_name='deleted_fee_charges')
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE, related_name='deleted_fee_charges')
    fee_head = models.ForeignKey(FeeHead, on_delete=models.PROTECT, related_name='deleted_charges')
    fee_head_name = models.CharField(max_length=80, blank=True, help_text='Snapshot of fee head name at time of delete')
    month = models.CharField(max_length=20, blank=True, help_text='BS month of the waived charge')
    waived_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0,
        help_text='Amount that was (or would have been) charged — display only')
    reason = models.CharField(max_length=200, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'deleted_fee_charges'
        ordering = ['fee_head__name', 'month']
        unique_together = ['student', 'academic_year', 'fee_head', 'month']

    def __str__(self):
        return f"Deleted {self.fee_head_name or self.fee_head} ({self.month or '-'}) for {self.student}"


class CarryForwardDue(models.Model):
    student = models.ForeignKey('students.Student', on_delete=models.CASCADE, related_name='carry_forward_dues')
    from_academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.PROTECT, related_name='carry_forward_from')
    to_academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.PROTECT, related_name='carry_forward_to')
    fee_head = models.ForeignKey(FeeHead, on_delete=models.PROTECT, related_name='carry_forward_dues')
    fee_head_name = models.CharField(max_length=80, blank=True, help_text='Snapshot of fee head name at time of carry-forward')
    month = models.CharField(max_length=20, blank=True, help_text='BS month if monthly fee, blank for one-time')
    original_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0, help_text='Original fee amount in previous session')
    paid_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0, help_text='Amount already paid in previous session')
    due_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0, help_text='Remaining due carried forward')
    amount_settled = models.DecimalField(max_digits=10, decimal_places=2, default=0, help_text='Amount settled in the new session')
    is_fully_settled = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'carry_forward_dues'
        ordering = ['student', 'fee_head', 'month']

    def __str__(self):
        return f"{self.student} | {self.fee_head_name} | Due: Rs. {self.due_amount} | {self.from_academic_year} -> {self.to_academic_year}"


# ---------------------------------------------------------------------------
# Student facilities
#
# Transport, hostel and library already have modules that own their records -
# TransportAllocation, HostelAllocation, LibraryMember - and those are not
# duplicated here. This pair of tables covers what has NO home: canteen meal
# plans, sports and ECA clubs, uniform issue, educational tours, insurance, and
# whatever a school decides to add next.
#
# The point of making the master configurable is that a new facility should not
# need a code change. A school adding "Bus Repair Levy" or "Robotics Club" adds
# a row on the setup screen and it appears everywhere immediately.
#
# History is kept by never overwriting: changing a student's bus or room ends
# the old assignment and opens a new one, so "Bus-01 from Baisakh to Ashadh,
# Bus-03 from Shrawan" stays answerable years later.
# ---------------------------------------------------------------------------

FACILITY_CATEGORY_CHOICES = [
    ('transport', 'Transport'),
    ('hostel', 'Hostel'),
    ('library', 'Library'),
    ('meal', 'Meal / Canteen'),
    ('medical', 'Medical'),
    ('sports', 'Sports'),
    ('eca', 'Extra-Curricular'),
    ('academic_support', 'Academic Support'),
    ('welfare', 'Student Welfare'),
    ('other', 'Other'),
]


class Facility(models.Model):
    """A service the school can offer a student. Configuration, not enrolment."""

    name = models.CharField(max_length=100, unique=True)
    code = models.CharField(max_length=20, unique=True, db_index=True)
    category = models.CharField(
        max_length=30, choices=FACILITY_CATEGORY_CHOICES, default='other')
    description = models.TextField(blank=True)
    is_fee_applicable = models.BooleanField(
        default=False,
        help_text='Whether this facility costs the family money. Drives whether '
                  'the fee screens warn about it; the amount itself always comes '
                  'from the linked fee head, never from here.')
    fee_head = models.ForeignKey(
        FeeHead, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='facilities',
        help_text='Where this facility\'s charges are posted. Optional: a club '
                  'or a tour with no fee simply has no head.')
    requires_approval = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    sort_order = models.IntegerField(default=100)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'facilities'
        ordering = ['sort_order', 'name']

    def __str__(self):
        return f"{self.name} ({self.get_category_display()})"


class StudentFacility(models.Model):
    """One student enrolled in one facility, for one session.

    Session-scoped and dated rather than overwritten, which is what makes the
    history question answerable: a student who moves bus in Shrawan has two rows,
    each with its own window, and both remain true.
    """

    STATUS_CHOICES = [
        ('pending', 'Pending Approval'),
        ('active', 'Active'),
        ('rejected', 'Rejected'),
        ('ended', 'Ended'),
    ]

    student = models.ForeignKey(
        'students.Student', on_delete=models.CASCADE, related_name='facility_enrollments')
    facility = models.ForeignKey(Facility, on_delete=models.CASCADE, related_name='enrollments')
    academic_year = models.ForeignKey(
        'students.AcademicYear', on_delete=models.CASCADE, related_name='facility_enrollments')
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='active')
    detail = models.CharField(
        max_length=120, blank=True,
        help_text='The part specific to this student: "Football, left wing", '
                  '"Breakfast + Lunch". Kept here rather than on the facility so '
'two students on the same facility can differ.')
    remarks = models.CharField(max_length=200, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='facilities_created')
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='facilities_updated')
    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='facility_approvals')
    approved_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'student_facilities'
        ordering = ['-academic_year', 'facility__sort_order', 'facility__name']
        indexes = [
            models.Index(fields=['student', 'academic_year'], name='idx_stufac_stu_year'),
            models.Index(fields=['facility', 'status'], name='idx_stufac_fac_status'),
        ]

    def __str__(self):
        return f"{self.student} - {self.facility} ({self.academic_year})"

    @property
    def is_live(self):
        """Whether this enrolment is in force today.

        `status` alone is not enough: a row left 'active' with an end date in the
        past is history, not a live enrolment, and billing it would be exactly the
        kind of stale record this design exists to avoid.
        """
        if self.status not in ('active',):
            return False
        today = timezone.localdate()
        if self.start_date and today < self.start_date:
            return False
        if self.end_date and today > self.end_date:
            return False
        return True

    @property
    def counts_for_fees(self):
        """Whether this enrolment may influence the fee calculation.

        Approval is the gate, not enrolment: a facility marked
        requires_approval stays out of billing until somebody signs it off, so a
        pending request cannot quietly reduce a bill.
        """
        return self.is_live and not (self.facility.requires_approval and self.status != 'active')


class ReceiptSetting(models.Model):
    """Singleton receipt numbering/printing configuration."""
    SINGLETON_ID = 1
    NUMBER_FORMAT_CHOICES = [
        ('session', 'Session-wise (2083-000001)'),
        ('global', 'Global (receipt-pay-000001)'),
    ]

    id = models.PositiveSmallIntegerField(primary_key=True, default=SINGLETON_ID, editable=False)
    number_format = models.CharField(max_length=10, choices=NUMBER_FORMAT_CHOICES, default='session')
    footer_text = models.TextField(blank=True, default='Thank you for your payment!')

    class Meta:
        db_table = 'receipt_settings'

    def __str__(self):
        return 'Receipt Settings'

    @classmethod
    def load(cls):
        obj, _ = cls.objects.get_or_create(pk=cls.SINGLETON_ID)
        return obj
