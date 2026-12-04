import logging

logger = logging.getLogger(__name__)

"""Income services.

Single source of truth for the income lifecycle. Every confirmed income
creates a double-entry Receipt voucher in the accounting app:

    Dr  Cash/Bank asset account        = total amount received
    Cr  Income ledger account          = net income portion
    Cr  VAT Payable (when applicable)  = tax portion

Fee-collection payments are automatically converted into *system generated*
income transactions (never duplicated manually). All operations are atomic
and idempotent where appropriate.
"""
from decimal import Decimal, ROUND_HALF_UP

from django.db import transaction
from django.utils import timezone

CENT = Decimal('0.01')


class IncomeError(Exception):
    """Raised for any income business-rule violation."""


def _d(value):
    return Decimal(value or 0)


def _q(value):
    return _d(value).quantize(CENT, rounding=ROUND_HALF_UP)


def _post_voucher(voucher, user=None):
    """Post a voucher, translating accounting validation errors into
    IncomeError so the API returns a clean 400 instead of a 500."""
    from apps.accounting.services import VoucherValidationError, post_voucher
    try:
        return post_voucher(voucher, approved_by=user)
    except VoucherValidationError as exc:
        raise IncomeError(str(exc)) from exc


def _reverse_voucher(voucher, user=None):
    from apps.accounting.services import VoucherValidationError, reverse_voucher
    try:
        return reverse_voucher(voucher, created_by=user)
    except VoucherValidationError as exc:
        raise IncomeError(str(exc)) from exc


# ---------------------------------------------------------------- numbering
def next_income_no():
    from django.db.models import Max
    from apps.payments.services import next_document_no
    from .models import IncomeTransaction
    return next_document_no(
        'income', prefix='INC',
        seed_max=lambda: IncomeTransaction.objects.aggregate(
            m=Max('id'))['m'] or 0,
    )


def next_income_receipt_no(academic_year):
    """Reuse the school's centralized receipt numbering (same series as fee
    receipts) so numbers never clash across income sources."""
    from apps.payments.services import next_receipt_no
    return next_receipt_no(academic_year)


# -------------------------------------------------------------- account ids
def get_or_create_account(code, name, account_type):
    from apps.accounting.models import ChartOfAccount
    acc = ChartOfAccount.objects.filter(code=code).first()
    if acc:
        return acc
    return ChartOfAccount.objects.create(
        code=code, name=name, account_type=account_type,
    )


def get_or_create_cash_account():
    from apps.accounting.models import ChartOfAccount
    acc = ChartOfAccount.objects.filter(
        code='11100', account_type='Asset', is_group=False
    ).first()
    if acc:
        return acc
    acc = ChartOfAccount.objects.filter(
        account_type='Asset', is_group=False, name__icontains='Cash'
    ).first()
    if acc:
        return acc
    return get_or_create_account('11100', 'Cash in Hand', 'Asset')


def get_or_create_bank_account():
    from apps.accounting.models import ChartOfAccount
    acc = ChartOfAccount.objects.filter(
        code='11300', account_type='Asset', is_group=False
    ).first()
    if acc:
        return acc
    acc = ChartOfAccount.objects.filter(
        account_type='Asset', is_group=False, name__icontains='Bank'
    ).first()
    if acc:
        return acc
    return get_or_create_account('11300', 'Bank Accounts', 'Asset')


def get_vat_payable_account():
    """Return the VAT Payable (output VAT) liability ledger.

    Prefers an explicitly named VAT account. Falls back to a dedicated
    code (22201) and finally creates a 'VAT Payable' ledger so tax is
    never silently credited to the income account (previous behaviour
    resolved code 22100 which is 'Bank Loan' in the seeded chart).
    """
    from apps.accounting.models import ChartOfAccount
    acc = ChartOfAccount.objects.filter(
        account_type='Liability', is_group=False, name__icontains='VAT'
    ).first()
    if acc:
        return acc
    acc = ChartOfAccount.objects.filter(
        code='22201', account_type='Liability', is_group=False
    ).first()
    if acc:
        return acc
    return get_or_create_account('22201', 'VAT Payable (Output)', 'Liability')


def get_advance_fee_account():
    from apps.accounting.models import ChartOfAccount
    acc = ChartOfAccount.objects.filter(
        code='21100', account_type='Liability', is_group=False
    ).first()
    if acc:
        return acc
    acc = ChartOfAccount.objects.filter(
        account_type='Liability', is_group=False, name__icontains='Advance'
    ).first()
    if acc:
        return acc
    return get_or_create_account('21100', 'Advance Fee (Student)', 'Liability')


# -------------------------------------------------------------- period logic
def resolve_fiscal_year(date):
    from apps.school.models import FiscalYear
    fy = FiscalYear.objects.filter(
        start_date__lte=date, end_date__gte=date
    ).first()
    if fy:
        return fy
    return FiscalYear.objects.filter(is_current=True).first()


def resolve_academic_year(date):
    from apps.students.models import AcademicYear
    ay = AcademicYear.objects.filter(
        start_date__lte=date, end_date__gte=date
    ).first()
    if ay:
        return ay
    return AcademicYear.objects.filter(is_current=True).first()


# ------------------------------------------------------------ fee mapping
def resolve_fee_income_account(fee_head):
    """Return the income account credited for a fee head."""
    if fee_head and fee_head.income_account_id:
        return fee_head.income_account
    mapping = {
        'one_time': '41100',
        'monthly': '41200',
        'exam': '41300',
        'transport': '41400',
        'computer_lab': '41700',
        'library': '41600',
        'late_fee': '41800',
    }
    code = mapping.get(fee_head.condition if fee_head else '', '41200')
    from apps.accounting.models import ChartOfAccount
    acc = ChartOfAccount.objects.filter(
        code=code, account_type='Income', is_group=False
    ).first()
    if acc:
        return acc
    return ChartOfAccount.objects.filter(
        account_type='Income', is_group=False, name__icontains='Fee'
    ).first()


def get_or_create_fee_income_category():
    from .models import IncomeCategory
    from apps.accounting.models import ChartOfAccount
    cat = IncomeCategory.objects.filter(code='STUDENT_FEE').first()
    if cat:
        return cat
    acc = ChartOfAccount.objects.filter(
        code='41200', account_type='Income'
    ).first() or ChartOfAccount.objects.filter(
        account_type='Income', is_group=False
    ).first()
    return IncomeCategory.objects.create(
        name='Student Fee', code='STUDENT_FEE',
        income_account=acc, default_payment_method='Cash',
        description='System-generated income from fee collection',
    )


def get_or_create_admission_income_category():
    from .models import IncomeCategory
    from apps.accounting.models import ChartOfAccount
    cat = IncomeCategory.objects.filter(code='ADMISSION_FEE').first()
    if cat:
        return cat
    acc = ChartOfAccount.objects.filter(
        code='41100', account_type='Income'
    ).first() or ChartOfAccount.objects.filter(
        account_type='Income', is_group=False
    ).first()
    return IncomeCategory.objects.create(
        name='Admission Fee', code='ADMISSION_FEE',
        income_account=acc, default_payment_method='Cash',
        description='System-generated income from admission fee collection',
    )


PAYMENT_MODE_TO_METHOD = {
    'cash': 'Cash',
    'bank': 'Bank',
    'cheque': 'Cheque',
    'esewa': 'eSewa',
    'khalti': 'Khalti',
    'fonepay': 'Other',
    'ime_pay': 'IME Pay',
    'connect_ips': 'Bank',
    'prabhu_pay': 'Other',
    'qr': 'QR',
    'other': 'Other',
}


# ---------------------------------------------------------------- accounting
def build_voucher_items(*, deposit_account, credits, student=None, narration='',
                        extra_debits=None, deposit_amount=None):
    """Build (account, debit, credit, narration) line items for a voucher.

    `extra_debits` is an optional list of (account, amount) pairs debited in
    addition to the deposit account (e.g. relieving the advance-fee liability
    when a prior advance is consumed by the payment). When extra debits are
    present the deposit line must be exactly the cash deposited, so pass
    `deposit_amount` explicitly (defaults to the credits total).
    """
    credit_total = _q(sum(c[1] for c in credits))
    debit_total = _q(deposit_amount) if deposit_amount is not None else credit_total
    items = []
    if debit_total > 0:
        items.append({
            'account': deposit_account,
            'debit': debit_total,
            'credit': Decimal('0.00'),
            'narration': narration,
            'student': student,
        })
    for account, amount in (extra_debits or []):
        if _d(amount) > 0:
            items.append({
                'account': account,
                'debit': _q(amount),
                'credit': Decimal('0.00'),
                'narration': narration,
                'student': student,
            })
    for account, amount in credits:
        items.append({
            'account': account,
            'debit': Decimal('0.00'),
            'credit': _q(amount),
            'narration': narration,
            'student': student,
        })
    return items


def create_draft_voucher(*, income, deposit_account, credits, ref_no, user=None,
                         extra_debits=None, deposit_amount=None):
    from apps.accounting.models import Voucher, VoucherItem
    voucher = Voucher.objects.create(
        voucher_type='Receipt',
        date=income.date,
        date_bs=income.date_bs,
        fiscal_year=income.fiscal_year,
        description=f"Income: {income.income_no} - {income.title}",
        ref_no=ref_no,
        created_by=user,
    )
    for item in build_voucher_items(
        deposit_account=deposit_account, credits=credits,
        student=income.student, narration=income.title,
        extra_debits=extra_debits, deposit_amount=deposit_amount,
    ):
        VoucherItem.objects.create(voucher=voucher, **item)
    return voucher


def _amount_fields(*, amount, discount, tax_rate, tax_applicable):
    amount = _q(amount)
    discount = _q(min(discount, amount)) if discount > 0 else _q(discount)
    taxable_amount = amount - discount
    tax_amount = Decimal('0.00')
    if tax_applicable and tax_rate and tax_rate > 0:
        tax_amount = _q(taxable_amount * _d(tax_rate) / Decimal(100))
    net_amount = taxable_amount
    total_amount = net_amount + tax_amount
    return {
        'amount': amount,
        'discount': discount,
        'taxable_amount': taxable_amount,
        'tax_rate': _d(tax_rate),
        'tax_amount': tax_amount,
        'net_amount': net_amount,
        'total_amount': total_amount,
    }


def resolve_deposit_account(payment_method, cash_account, bank_account):
    if payment_method in ('Bank', 'Cheque', 'Online Transfer', 'Mobile Banking',
                          'QR', 'Card', 'eSewa', 'Khalti', 'IME Pay'):
        if bank_account:
            bank_asset = get_or_create_bank_account()
            return bank_asset
        return get_or_create_bank_account()
    if cash_account:
        return cash_account
    return get_or_create_cash_account()


# ------------------------------------------------------------------ lifecycle
@transaction.atomic
def create_income_transaction(*, data, user=None, academic_year=None,
                              status='Pending'):
    """Create an income transaction plus its (draft) Receipt voucher.

    `data` is the validated payload dict. Returns the IncomeTransaction.
    """
    from .models import IncomeTransaction

    amount = _q(data.get('amount', 0))
    if amount <= 0:
        raise IncomeError('Amount must be greater than zero.')

    category = data.get('category')
    if not category or not category.is_active:
        raise IncomeError('Select a valid active income category.')

    income_account = data.get('income_account') or category.income_account
    if not income_account:
        raise IncomeError(
            f'No income account is mapped to category "{category.name}". '
            'Configure the category in Income Categories first.'
        )
    from apps.accounting.models import ChartOfAccount
    if not isinstance(income_account, ChartOfAccount):
        income_account = ChartOfAccount.objects.filter(pk=income_account).first()
    if not income_account:
        raise IncomeError('Invalid income account.')
    if income_account.account_type != 'Income' or income_account.is_group:
        raise IncomeError('Income account must be an active leaf income ledger.')
    if not income_account.is_active:
        raise IncomeError('Income account is inactive.')

    date = data.get('date')
    if not date:
        raise IncomeError('Income date is required.')
    fiscal_year = resolve_fiscal_year(date)
    if fiscal_year and fiscal_year.is_closed:
        raise IncomeError(
            f'Fiscal year "{fiscal_year.name}" is closed. '
            'No income can be recorded into a closed fiscal year.'
        )
    session = data.get('academic_year') or academic_year or resolve_academic_year(date)

    payment_method = data.get('payment_method') or category.default_payment_method or 'Cash'

    discount = _q(data.get('discount', 0) or 0)
    if discount < 0:
        raise IncomeError('Discount cannot be negative.')
    tax_applicable = data.get('tax_applicable', category.tax_applicable)
    tax_rate = _d(data.get('tax_rate', category.tax_rate if tax_applicable else 0))
    fin = _amount_fields(amount=amount, discount=discount,
                         tax_rate=tax_rate, tax_applicable=tax_applicable)

    cash_account = data.get('cash_account')
    bank_account = data.get('bank_account')
    deposit_account = resolve_deposit_account(payment_method, cash_account, bank_account)
    if not deposit_account:
        raise IncomeError('A cash/bank deposit account could not be resolved.')

    income_no = next_income_no()
    receipt_no = next_income_receipt_no(session) if session else ''

    tx = IncomeTransaction.objects.create(
        income_no=income_no,
        receipt_no=receipt_no,
        title=data.get('title') or category.name,
        description=data.get('description', ''),
        reference_number=data.get('reference_number', ''),
        date=date,
        date_bs=data.get('date_bs', ''),
        fiscal_year=fiscal_year,
        academic_year=session,
        category=category,
        subcategory=data.get('subcategory'),
        source_type=data.get('source_type', 'Other'),
        source_name=data.get('source_name', ''),
        source_reference=data.get('source_reference', ''),
        student=data.get('student'),
        student_admission_no=data.get('student_admission_no', ''),
        student_name=data.get('student_name', ''),
        class_name=data.get('class_name', ''),
        section_name=data.get('section_name', ''),
        payer_name=data.get('payer_name', ''),
        contact_number=data.get('contact_number', ''),
        address=data.get('address', ''),
        pan_vat_number=data.get('pan_vat_number', ''),
        **fin,
        payment_method=payment_method,
        bank_account=bank_account,
        cash_account=cash_account,
        deposit_account=deposit_account,
        income_account=income_account,
        transaction_reference=data.get('transaction_reference', ''),
        cheque_number=data.get('cheque_number', ''),
        cheque_bank_name=data.get('cheque_bank_name', ''),
        cheque_date=data.get('cheque_date'),
        cheque_date_bs=data.get('cheque_date_bs', ''),
        cheque_status=data.get('cheque_status', ''),
        source='manual',
        created_by=user,
        remarks=data.get('remarks', ''),
    )

    # credits: income account (+ VAT payable when applicable)
    credits = [(income_account, fin['net_amount'])]
    if fin['tax_amount'] > 0:
        vat_acc = get_vat_payable_account()
        if vat_acc:
            credits.append((vat_acc, fin['tax_amount']))
        else:
            credits = [(income_account, fin['total_amount'])]

    voucher = create_draft_voucher(
        income=tx, deposit_account=deposit_account, credits=credits,
        ref_no=data.get('reference_number') or income_no, user=user,
    )
    tx.voucher = voucher

    if status == 'Posted':
        _post_voucher(voucher, user=user)
        tx.status = 'Posted'
        tx.approved_by = user
        tx.approved_at = timezone.now()
    else:
        tx.status = status

    tx.save(update_fields=[
        'voucher', 'status', 'approved_by', 'approved_at', 'updated_at',
    ])

    _audit('CREATE', tx, user, request=None,
           description=f'Income {tx.income_no} created (Rs. {tx.total_amount}).')
    return tx


@transaction.atomic
def update_income_transaction(tx, *, data, user=None):
    """Update a draft/pending income and its draft voucher."""
    from .models import IncomeTransaction
    if tx.status not in ('Draft', 'Pending'):
        raise IncomeError(
            f'Only draft/pending income can be edited. '
            f'Current status: {tx.status}.'
        )
    if tx.voucher_id and tx.voucher.status != 'Draft':
        raise IncomeError('Voucher is already posted. Cannot edit income.')

    amount = _q(data.get('amount', tx.amount))
    if amount <= 0:
        raise IncomeError('Amount must be greater than zero.')
    category = data.get('category', tx.category)
    if not category or not category.is_active:
        raise IncomeError('Select a valid active income category.')

    income_account = data.get('income_account') or category.income_account or tx.income_account
    from apps.accounting.models import ChartOfAccount
    if not isinstance(income_account, ChartOfAccount):
        income_account = ChartOfAccount.objects.filter(pk=income_account).first()
    if not income_account or income_account.account_type != 'Income' or income_account.is_group:
        raise IncomeError('Income account must be an active leaf income ledger.')

    date = data.get('date', tx.date)
    fiscal_year = resolve_fiscal_year(date)
    if fiscal_year and fiscal_year.is_closed:
        raise IncomeError(
            f'Fiscal year "{fiscal_year.name}" is closed. '
            'No income can be moved into a closed fiscal year.'
        )
    session = data.get('academic_year', tx.academic_year) or resolve_academic_year(date)
    payment_method = data.get('payment_method', tx.payment_method)

    discount = _q(data.get('discount', tx.discount) or 0)
    if discount < 0:
        raise IncomeError('Discount cannot be negative.')
    tax_applicable = data.get('tax_applicable', bool(tx.tax_amount > 0) or category.tax_applicable)
    tax_rate = _d(data.get('tax_rate', tx.tax_rate if tax_applicable else 0))
    fin = _amount_fields(amount=amount, discount=discount,
                         tax_rate=tax_rate, tax_applicable=tax_applicable)

    cash_account = data.get('cash_account', tx.cash_account)
    bank_account = data.get('bank_account', tx.bank_account)
    deposit_account = resolve_deposit_account(payment_method, cash_account, bank_account)

    for field in ('title', 'description', 'reference_number', 'date_bs',
                  'source_type', 'source_name', 'source_reference', 'student',
                  'student_admission_no', 'student_name', 'class_name',
                  'section_name', 'payer_name', 'contact_number', 'address',
                  'pan_vat_number', 'transaction_reference', 'cheque_number',
                  'cheque_bank_name', 'cheque_date', 'cheque_date_bs',
                  'cheque_status', 'remarks', 'subcategory'):
        if field in data:
            setattr(tx, field, data[field])
    tx.category = category
    tx.income_account = income_account
    tx.payment_method = payment_method
    tx.bank_account = bank_account
    tx.cash_account = cash_account
    tx.deposit_account = deposit_account
    tx.fiscal_year = fiscal_year
    tx.academic_year = session
    tx.date = date
    for k, v in fin.items():
        setattr(tx, k, v)
    tx.updated_by = user
    tx.save()

    # rebuild draft voucher items
    if tx.voucher_id:
        tx.voucher.items.all().delete()
        credits = [(income_account, fin['net_amount'])]
        if fin['tax_amount'] > 0:
            vat_acc = get_vat_payable_account()
            if vat_acc:
                credits.append((vat_acc, fin['tax_amount']))
            else:
                credits = [(income_account, fin['total_amount'])]
        tx.voucher.date = date
        tx.voucher.date_bs = tx.date_bs
        tx.voucher.fiscal_year = fiscal_year
        tx.voucher.description = f"Income: {tx.income_no} - {tx.title}"
        tx.voucher.ref_no = data.get('reference_number') or tx.income_no
        tx.voucher.save()
        from apps.accounting.models import VoucherItem
        for item in build_voucher_items(
            deposit_account=deposit_account, credits=credits,
            student=tx.student, narration=tx.title,
        ):
            VoucherItem.objects.create(voucher=tx.voucher, **item)

    _audit('UPDATE', tx, user, request=None,
           description=f'Income {tx.income_no} updated.')
    return tx


@transaction.atomic
def approve_income(tx, *, user=None):
    if tx.status not in ('Draft', 'Pending'):
        raise IncomeError(f'Only draft/pending income can be approved. Status: {tx.status}.')
    tx.status = 'Approved'
    tx.approved_by = user
    tx.approved_at = timezone.now()
    tx.updated_by = user
    tx.save(update_fields=['status', 'approved_by', 'approved_at', 'updated_by', 'updated_at'])
    _audit('APPROVE', tx, user, request=None,
           description=f'Income {tx.income_no} approved.')
    return tx


@transaction.atomic
def post_income(tx, *, user=None):
    if tx.status in ('Cancelled', 'Reversed'):
        raise IncomeError(f'Cannot post a {tx.status.lower()} income.')
    if tx.status == 'Posted':
        raise IncomeError('Income is already posted.')

    if not tx.voucher_id:
        raise IncomeError('Income has no voucher. Recreate the transaction.')
    if tx.voucher.status == 'Cancelled':
        raise IncomeError('Voucher is cancelled. Cannot post income.')

    _post_voucher(tx.voucher, user=user)
    tx.status = 'Posted'
    if not tx.approved_at:
        tx.approved_by = user
        tx.approved_at = timezone.now()
    tx.updated_by = user
    tx.save(update_fields=['status', 'approved_by', 'approved_at', 'updated_by', 'updated_at'])
    _audit('POST', tx, user, request=None,
           description=f'Income {tx.income_no} posted (voucher {tx.voucher.voucher_no}).')
    return tx


@transaction.atomic
def cancel_income(tx, *, user=None, reason=''):
    if tx.status == 'Posted':
        raise IncomeError(
            'Income is already posted. Use reversal to correct it (accounting rule).'
        )
    if tx.status in ('Cancelled', 'Reversed'):
        raise IncomeError(f'Income is already {tx.status.lower()}.')

    if tx.voucher_id and tx.voucher.status == 'Draft':
        tx.voucher.status = 'Cancelled'
        tx.voucher.save(update_fields=['status', 'updated_at'])
    tx.status = 'Cancelled'
    tx.cancelled_by = user
    tx.cancelled_at = timezone.now()
    if reason:
        tx.remarks = (tx.remarks + '\n' + reason).strip()
    tx.updated_by = user
    tx.save(update_fields=['status', 'cancelled_by', 'cancelled_at', 'remarks', 'updated_by', 'updated_at'])
    _audit('CANCEL', tx, user, request=None,
           description=f'Income {tx.income_no} cancelled.')
    return tx


@transaction.atomic
def reverse_income(tx, *, user=None, reason=''):
    if tx.status != 'Posted':
        raise IncomeError('Only posted income can be reversed.')
    if not tx.voucher_id or tx.voucher.status != 'Posted':
        raise IncomeError('Posted income must have a posted voucher to reverse.')

    reversal = _reverse_voucher(tx.voucher, user=user)
    tx.reversal_voucher = reversal
    tx.status = 'Reversed'
    tx.reversed_by = user
    tx.reversed_at = timezone.now()
    if reason:
        tx.remarks = (tx.remarks + '\n' + reason).strip()
    tx.updated_by = user
    tx.save(update_fields=['reversal_voucher', 'status', 'reversed_by',
                           'reversed_at', 'remarks', 'updated_by', 'updated_at'])
    _audit('OTHER', tx, user, request=None,
           description=f'Income {tx.income_no} reversed (voucher {reversal.voucher_no}).')
    return tx


# ------------------------------------------------------------ fee integration
@transaction.atomic
def record_fee_payment_income(payment, user=None):
    """Convert a fee-collection Payment into a posted system income + voucher.

    Idempotent: a payment can only ever produce ONE income transaction
    (enforced by the unique payment constraint on IncomeTransaction).
    """
    from .models import IncomeTransaction
    existing = IncomeTransaction.objects.filter(payment=payment).first()
    if existing:
        return existing
    if getattr(payment, 'is_reversed', False) or payment.status == 'Reversed':
        return None

    from apps.accounting.models import ChartOfAccount

    category = get_or_create_fee_income_category()
    income_no = next_income_no()
    receipt_no = payment.receipt_no or next_income_receipt_no(payment.academic_year)

    credits = []
    advance_portion = Decimal('0.00')
    item_account_codes = []

    for pi in payment.items.select_related('fee_head'):
        acc = resolve_fee_income_account(pi.fee_head)
        # Total applied on the line (cash base + consumed advance + fine):
        # both cash and consumed advance earn fee income.
        applied = _q(_d(pi.amount) + _d(pi.advance_amount) + _d(pi.fine))
        if applied <= 0:
            continue
        if acc:
            item_account_codes.append(acc.code)
            credits.append([acc, applied])
        else:
            credits.append([get_or_create_cash_account(), applied])

    for cf in payment.cf_settlements.select_related('carry_forward_due__fee_head'):
        fh = getattr(cf.carry_forward_due, 'fee_head', None)
        acc = resolve_fee_income_account(fh)
        if acc:
            credits.append([acc, _q(cf.amount)])
        else:
            credits.append([get_or_create_cash_account(), _q(cf.amount)])

    if _d(payment.advance) > 0:
        credits.append([get_advance_fee_account(), _q(payment.advance)])
        advance_portion = _q(payment.advance)

    # Prior advance consumed by this payment: relieve the advance-fee
    # liability (debit) while the applied dues earn income (credit above).
    # Dr deposit (cash) + Dr advance-liability (consumed)
    #   == Cr income (applied) + Cr advance-liability (new advance).
    consumed = _q(_d(getattr(payment, 'advance_consumed', 0) or 0))
    extra_debits = []
    if consumed > 0:
        extra_debits.append([get_advance_fee_account(), consumed])

    # Categorize income by what is actually being paid: a payment made purely
    # of Admission Fee (account 41100) heads becomes ADMISSION_FEE income,
    # otherwise it stays as Student Fee.
    if item_account_codes and _d(payment.advance) <= 0 and all(
        code == '41100' for code in item_account_codes
    ):
        category = get_or_create_admission_income_category()
    else:
        category = get_or_create_fee_income_category()

    # merge credits per account
    merged = {}
    for acc, amt in credits:
        merged[acc.id] = (acc, _d(merged.get(acc.id, (None, Decimal('0.00')))[1]) + _d(amt))
    credits = [(acc, _q(total)) for acc, total in merged.values()]

    total = _q(payment.amount)
    # Income earned = cash applied now + prior advance consumed now
    #             = (cash - new advance) + consumed advance.
    income_portion = _q(total - advance_portion + consumed)

    payment_method = PAYMENT_MODE_TO_METHOD.get(payment.payment_mode, 'Other')
    deposit_account = (get_or_create_bank_account()
                       if payment_method in ('Bank', 'Cheque', 'Online Transfer',
                                             'Mobile Banking', 'QR', 'Card', 'eSewa', 'Khalti', 'IME Pay')
                       else get_or_create_cash_account())
    cash_account = deposit_account if deposit_account.code.startswith('111') else get_or_create_cash_account()

    tx = IncomeTransaction.objects.create(
        income_no=income_no,
        receipt_no=receipt_no,
        title=f'Fee payment - {payment.student.full_name}',
        description=payment.remarks or 'Fee collection payment',
        reference_number=payment.payment_no,
        date=payment.date,
        date_bs=payment.date_bs,
        fiscal_year=resolve_fiscal_year(payment.date),
        academic_year=payment.academic_year,
        category=category,
        source_type='Student',
        source_name=payment.student.full_name,
        source_reference=payment.payment_no,
        student=payment.student,
        student_admission_no=payment.student.admission_no or '',
        student_name=payment.student.full_name,
        class_name=str(payment.student.current_class.name if payment.student.current_class else ''),
        section_name=str(payment.student.section.name if payment.student.section else ''),
        payer_name=payment.student.full_name,
        amount=total,
        discount=Decimal('0.00'),
        taxable_amount=income_portion,
        tax_rate=Decimal('0.00'),
        tax_amount=Decimal('0.00'),
        net_amount=income_portion,
        total_amount=total,
        payment_method=payment_method,
        cash_account=cash_account,
        deposit_account=deposit_account,
        income_account=category.income_account,
        transaction_reference=payment.transaction_id or '',
        status='Posted',
        source='system',
        is_system_generated=True,
        voucher=None,
        payment=payment,
        created_by=user,
    )

    voucher = create_draft_voucher(
        income=tx, deposit_account=deposit_account, credits=credits,
        ref_no=payment.payment_no, user=user, extra_debits=extra_debits,
        # The deposit line is exactly the cash received; consumed advance is
        # covered by the extra advance-liability debit, keeping Dr == Cr.
        deposit_amount=_q(payment.amount),
    )
    tx.voucher = voucher

    _post_voucher(voucher, user=user)
    tx.save(update_fields=['voucher', 'updated_at'])

    _audit('CREATE', tx, user, request=None,
           description=f'System income {tx.income_no} from fee payment {payment.payment_no}.')
    return tx


@transaction.atomic
def reverse_fee_payment_income(payment, user=None, reason=''):
    """Reverse the system income + voucher linked to a fee payment."""
    from .models import IncomeTransaction
    tx = IncomeTransaction.objects.filter(payment=payment).first()
    if not tx:
        return None
    if tx.status == 'Reversed':
        return tx

    if tx.voucher_id and tx.voucher.status == 'Posted':
        reversal = _reverse_voucher(tx.voucher, user=user)
        tx.reversal_voucher = reversal

    tx.status = 'Reversed'
    tx.reversed_by = user
    tx.reversed_at = timezone.now()
    if reason:
        tx.remarks = (tx.remarks + '\n' + reason).strip()
    tx.updated_by = user
    tx.save(update_fields=['reversal_voucher', 'status', 'reversed_by',
                           'reversed_at', 'remarks', 'updated_by', 'updated_at'])
    _audit('OTHER', tx, user, request=None,
           description=f'System income {tx.income_no} reversed with fee payment {payment.payment_no}.')
    return tx


# -------------------------------------------------------------------- audit
def _audit(action, tx, user, request=None, description=''):
    try:
        from apps.audit_log.services import record_audit
        record_audit(
            user=user, action=action, module='FINANCE',
            model_name='IncomeTransaction', object_id=tx.id,
            object_repr=tx.income_no, description=description, request=request,
        )
    except Exception:
        logger.exception("Audit record write failed")