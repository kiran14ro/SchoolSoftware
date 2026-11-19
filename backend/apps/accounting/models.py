from django.conf import settings
from django.db import models


class ChartOfAccount(models.Model):
    ACCOUNT_TYPE_CHOICES = [
        ('Asset', 'Asset'),
        ('Liability', 'Liability'),
        ('Income', 'Income'),
        ('Expense', 'Expense'),
        ('Equity', 'Equity'),
    ]

    name = models.CharField(max_length=200)
    code = models.CharField(max_length=20, unique=True)
    account_type = models.CharField(max_length=20, choices=ACCOUNT_TYPE_CHOICES)
    parent = models.ForeignKey(
        'self', on_delete=models.CASCADE, null=True, blank=True, related_name='children'
    )
    is_group = models.BooleanField(default=False, help_text='Group head, not a ledger')
    description = models.TextField(blank=True)
    opening_balance = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'chart_of_accounts'
        ordering = ['code']

    def __str__(self):
        return f"{self.code} - {self.name}"


class Voucher(models.Model):
    VOUCHER_TYPE_CHOICES = [
        ('Receipt', 'Receipt'),
        ('Payment', 'Payment'),
        ('Journal', 'Journal'),
        ('Contra', 'Contra'),
        ('Debit Note', 'Debit Note'),
        ('Credit Note', 'Credit Note'),
    ]
    STATUS_CHOICES = [
        ('Draft', 'Draft'),
        ('Posted', 'Posted'),
        ('Cancelled', 'Cancelled'),
    ]

    voucher_no = models.CharField(max_length=30, unique=True)
    voucher_type = models.CharField(max_length=20, choices=VOUCHER_TYPE_CHOICES)
    date = models.DateField()
    date_bs = models.CharField(max_length=20, blank=True)
    fiscal_year = models.ForeignKey(
        'school.FiscalYear', on_delete=models.SET_NULL, null=True, blank=True
    )
    description = models.TextField(blank=True)
    total_amount = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='Draft')
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='vouchers'
    )
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='approved_vouchers'
    )
    ref_no = models.CharField(
        max_length=80, blank=True, help_text='Reference number from payment/invoice'
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'vouchers'
        ordering = ['-date', '-created_at']

    def save(self, *args, **kwargs):
        if not self.voucher_no:
            from .services import next_voucher_no
            self.voucher_no = next_voucher_no()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.voucher_type}: {self.voucher_no} ({self.date})"


class VoucherItem(models.Model):
    voucher = models.ForeignKey(Voucher, on_delete=models.CASCADE, related_name='items')
    account = models.ForeignKey(ChartOfAccount, on_delete=models.CASCADE, related_name='voucher_items')
    debit = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    credit = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    narration = models.CharField(max_length=200, blank=True)
    student = models.ForeignKey(
        'students.Student', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='accounting_entries'
    )

    class Meta:
        db_table = 'voucher_items'

    def __str__(self):
        return f"{self.voucher}: {self.account} = Dr{self.debit}/Cr{self.credit}"


class LedgerReport(models.Model):
    account = models.ForeignKey(
        ChartOfAccount, on_delete=models.CASCADE, related_name='ledger_entries'
    )
    fiscal_year = models.ForeignKey(
        'school.FiscalYear', on_delete=models.SET_NULL, null=True, blank=True
    )
    opening_balance = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    total_debit = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    total_credit = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    closing_balance = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    last_updated = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'ledger_reports'
        unique_together = ['account', 'fiscal_year']

    def __str__(self):
        return f"{self.account} - {self.fiscal_year}"


class BankReconciliation(models.Model):
    account = models.ForeignKey(
        ChartOfAccount, on_delete=models.CASCADE,
        limit_choices_to={'account_type': 'Asset'},
        related_name='reconciliations'
    )
    statement_date = models.DateField()
    statement_date_bs = models.CharField(max_length=20, blank=True)
    bank_balance = models.DecimalField(max_digits=15, decimal_places=2)
    book_balance = models.DecimalField(max_digits=15, decimal_places=2)
    difference = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    is_reconciled = models.BooleanField(default=False)
    reconciled_date = models.DateField(null=True, blank=True)
    reconciled_date_bs = models.CharField(max_length=20, blank=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'bank_reconciliations'
        ordering = ['-statement_date']

    def __str__(self):
        return f"{self.account} - {self.statement_date}"


class AccountSeed(models.Model):
    seeded = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'account_seeds'

    def __str__(self):
        return f"Seeded: {self.seeded}"


class DocumentSequence(models.Model):
    name = models.CharField(max_length=50, unique=True)
    last_value = models.PositiveBigIntegerField(default=0)

    class Meta:
        db_table = 'document_sequences'

    def __str__(self):
        return f"{self.name}: {self.last_value}"


class BankAccount(models.Model):
    ACCOUNT_TYPES = [
        ('savings', 'Savings'),
        ('current', 'Current'),
        ('fixed_deposit', 'Fixed Deposit'),
        ('loan', 'Loan'),
    ]
    bank_name = models.CharField(max_length=200)
    account_name = models.CharField(max_length=200)
    account_no = models.CharField(max_length=100, unique=True)
    account_type = models.CharField(max_length=20, choices=ACCOUNT_TYPES, default='savings')
    branch = models.CharField(max_length=200, blank=True)
    opening_balance = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    current_balance = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    is_active = models.BooleanField(default=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['bank_name']

    def __str__(self):
        return f"{self.bank_name} - {self.account_no}"
