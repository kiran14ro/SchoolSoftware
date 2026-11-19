from django.conf import settings
from django.db import models
from django.db.models import Q


PAYMENT_METHOD_CHOICES = [
    ('Cash', 'Cash'),
    ('Bank', 'Bank Transfer'),
    ('Cheque', 'Cheque'),
    ('Online Transfer', 'Online Transfer'),
    ('QR', 'QR Payment'),
    ('Mobile Banking', 'Mobile Banking'),
    ('Card', 'Card'),
    ('eSewa', 'eSewa'),
    ('Khalti', 'Khalti'),
    ('IME Pay', 'IME Pay'),
    ('Other', 'Other'),
]

SOURCE_TYPE_CHOICES = [
    ('Student', 'Student'),
    ('Parent', 'Parent'),
    ('Government', 'Government'),
    ('Organization', 'Organization'),
    ('Donor', 'Donor'),
    ('Sponsor', 'Sponsor'),
    ('Bank', 'Bank'),
    ('Tenant', 'Tenant'),
    ('Customer', 'Customer'),
    ('Other', 'Other'),
]

STATUS_CHOICES = [
    ('Draft', 'Draft'),
    ('Pending', 'Pending Approval'),
    ('Approved', 'Approved'),
    ('Posted', 'Posted'),
    ('Cancelled', 'Cancelled'),
    ('Reversed', 'Reversed'),
]

CHEQUE_STATUS_CHOICES = [
    ('Received', 'Received'),
    ('Deposited', 'Deposited'),
    ('Cleared', 'Cleared'),
    ('Bounced', 'Bounced'),
    ('Cancelled', 'Cancelled'),
]

SOURCE_CHOICES = [
    ('manual', 'Manual'),
    ('system', 'System Generated'),
]


class IncomeCategory(models.Model):
    """Dynamic income category, mapped to an income account in the chart of
    accounts. Categories drive account postings and tax defaults."""
    name = models.CharField(max_length=200)
    code = models.CharField(max_length=30, unique=True,
                            help_text='Unique category code (e.g. DONATION)')
    parent = models.ForeignKey(
        'self', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='children', help_text='Parent category (subcategories)'
    )
    income_account = models.ForeignKey(
        'accounting.ChartOfAccount', on_delete=models.PROTECT,
        limit_choices_to={'account_type': 'Income', 'is_group': False},
        null=True, blank=True, related_name='income_categories',
        help_text='Income ledger account credited when this category is used'
    )
    default_payment_method = models.CharField(
        max_length=20, choices=PAYMENT_METHOD_CHOICES, default='Cash', blank=True
    )
    tax_applicable = models.BooleanField(default=False,
                                         help_text='VAT/tax applicable to this category')
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0,
                                   help_text='Default tax/VAT rate in percent')
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    sort_order = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'income_categories'
        ordering = ['sort_order', 'name']
        verbose_name_plural = 'Income Categories'

    def __str__(self):
        return f"{self.name} ({self.code})"


class IncomeTransaction(models.Model):
    """A school income transaction that is fully accounting-integrated.

    Every confirmed (Posted) income produces a double-entry Voucher:
        Dr  Cash/Bank account
        Cr  Income account (per category mapping)
    The transaction is linked to the voucher, receipt, fiscal year, academic
    session, source, payer and (where applicable) student and fee payment.
    """
    # ---- identity / numbering ----
    income_no = models.CharField(max_length=30, unique=True)
    receipt_no = models.CharField(max_length=30, blank=True, default='',
                                  help_text='Session-aware receipt number')
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    reference_number = models.CharField(max_length=100, blank=True,
                                        help_text='External reference number')

    # ---- dates / periods ----
    date = models.DateField()
    date_bs = models.CharField(max_length=20, blank=True)
    fiscal_year = models.ForeignKey(
        'school.FiscalYear', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='income_transactions'
    )
    academic_year = models.ForeignKey(
        'students.AcademicYear', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='income_transactions'
    )

    # ---- categorisation ----
    category = models.ForeignKey(
        IncomeCategory, on_delete=models.PROTECT, related_name='transactions',
        help_text='Income category (drives the credited account)'
    )
    subcategory = models.ForeignKey(
        IncomeCategory, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='sub_transactions'
    )

    # ---- source tracking ----
    source_type = models.CharField(max_length=20, choices=SOURCE_TYPE_CHOICES, default='Other')
    source_name = models.CharField(max_length=200, blank=True,
                                   help_text='Received from (donor, organization, tenant...)')
    source_reference = models.CharField(max_length=100, blank=True)
    student = models.ForeignKey(
        'students.Student', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='income_transactions'
    )
    student_admission_no = models.CharField(max_length=50, blank=True)
    student_name = models.CharField(max_length=200, blank=True)
    class_name = models.CharField(max_length=50, blank=True)
    section_name = models.CharField(max_length=50, blank=True)
    payer_name = models.CharField(max_length=200, blank=True)
    contact_number = models.CharField(max_length=50, blank=True)
    address = models.CharField(max_length=300, blank=True)
    pan_vat_number = models.CharField(max_length=50, blank=True)

    # ---- financial ----
    amount = models.DecimalField(max_digits=15, decimal_places=2,
                                 help_text='Gross amount received')
    discount = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    taxable_amount = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    tax_amount = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    net_amount = models.DecimalField(max_digits=15, decimal_places=2, default=0,
                                     help_text='Income portion (amount - discount)')
    total_amount = models.DecimalField(max_digits=15, decimal_places=2, default=0,
                                       help_text='Net + tax = amount actually received')

    # ---- payment ----
    payment_method = models.CharField(max_length=20, choices=PAYMENT_METHOD_CHOICES, default='Cash')
    bank_account = models.ForeignKey(
        'accounting.BankAccount', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='income_transactions'
    )
    cash_account = models.ForeignKey(
        'accounting.ChartOfAccount', on_delete=models.PROTECT,
        limit_choices_to={'account_type': 'Asset', 'is_group': False},
        null=True, blank=True, related_name='cash_income_transactions',
        help_text='Cash account debited for cash income'
    )
    deposit_account = models.ForeignKey(
        'accounting.ChartOfAccount', on_delete=models.PROTECT,
        limit_choices_to={'account_type': 'Asset', 'is_group': False},
        null=True, blank=True, related_name='deposit_income_transactions',
        help_text='Account debited (cash or bank asset account)'
    )
    income_account = models.ForeignKey(
        'accounting.ChartOfAccount', on_delete=models.PROTECT,
        limit_choices_to={'account_type': 'Income', 'is_group': False},
        null=True, blank=True, related_name='credited_income_transactions',
        help_text='Income ledger account credited (resolved from category)'
    )
    transaction_reference = models.CharField(max_length=120, blank=True,
                                             help_text='Bank/cheque/gateway reference')

    # ---- cheque support ----
    cheque_number = models.CharField(max_length=50, blank=True)
    cheque_bank_name = models.CharField(max_length=200, blank=True)
    cheque_date = models.DateField(null=True, blank=True)
    cheque_date_bs = models.CharField(max_length=20, blank=True)
    cheque_status = models.CharField(max_length=20, choices=CHEQUE_STATUS_CHOICES, blank=True, default='')

    # ---- status / provenance ----
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='Draft')
    source = models.CharField(max_length=10, choices=SOURCE_CHOICES, default='manual')
    is_system_generated = models.BooleanField(default=False)
    voucher = models.ForeignKey(
        'accounting.Voucher', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='income_transactions', help_text='Posted Receipt voucher'
    )
    reversal_voucher = models.ForeignKey(
        'accounting.Voucher', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='reversed_income_transactions'
    )
    payment = models.ForeignKey(
        'payments.Payment', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='income_transactions',
        help_text='Fee collection payment that generated this system income'
    )

    # ---- audit ----
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='created_incomes'
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='updated_incomes'
    )
    updated_at = models.DateTimeField(auto_now=True)
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='approved_incomes'
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    cancelled_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='cancelled_incomes'
    )
    cancelled_at = models.DateTimeField(null=True, blank=True)
    reversed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='reversed_incomes'
    )
    reversed_at = models.DateTimeField(null=True, blank=True)
    remarks = models.TextField(blank=True)

    class Meta:
        db_table = 'income_transactions'
        ordering = ['-date', '-created_at']
        constraints = [
            models.UniqueConstraint(
                fields=['reference_number'],
                condition=~Q(reference_number=''),
                name='unique_income_reference'
            ),
            models.UniqueConstraint(
                fields=['payment'],
                condition=~Q(payment__isnull=True),
                name='unique_income_payment'
            ),
        ]

    def __str__(self):
        return f"{self.income_no} - {self.title} - Rs. {self.total_amount} ({self.status})"


class IncomeAttachment(models.Model):
    income = models.ForeignKey(
        IncomeTransaction, on_delete=models.CASCADE, related_name='attachments'
    )
    file = models.FileField(upload_to='income/attachments/')
    name = models.CharField(max_length=200, blank=True)
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'income_attachments'
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.income.income_no} - {self.name or self.file.name}"