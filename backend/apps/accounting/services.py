from decimal import Decimal

from django.db import transaction

from .models import (
    AccountSeed,
    ChartOfAccount,
    DocumentSequence,
    LedgerReport,
    Voucher,
    VoucherItem,
)

VOUCHER_NO_PREFIX = 'VCH'
VOUCHER_NO_SEQUENCE = 'voucher'


class VoucherValidationError(Exception):
    """Raised when a voucher does not pass double-entry validation."""


def _normalise_amount(value):
    return Decimal(value or 0)


def validate_voucher_items(items):
    """Validate a list of voucher item dicts for double-entry correctness.

    Rules enforced:
      - at least two line items
      - at least one debit line and one credit line
      - total debit must equal total credit
      - no negative debit/credit amounts
      - only active, leaf (non-group) accounts may be posted
    """
    if len(items) < 2:
        raise VoucherValidationError('A voucher must have at least two line items.')

    total_debit = Decimal('0.00')
    total_credit = Decimal('0.00')
    has_debit = False
    has_credit = False

    for item in items:
        debit = _normalise_amount(item.get('debit'))
        credit = _normalise_amount(item.get('credit'))

        if debit < 0 or credit < 0:
            raise VoucherValidationError('Debit and credit amounts cannot be negative.')

        account = item.get('account')
        account_id = getattr(account, 'id', account)

        if account_id:
            account_obj = ChartOfAccount.objects.filter(pk=account_id).first()
            if account_obj is None:
                raise VoucherValidationError(f'Account {account_id} does not exist.')
            if account_obj.is_group:
                raise VoucherValidationError(
                    f'Cannot post to group account "{account_obj.name} ({account_obj.code})". Use a leaf ledger account.'
                )
            if not account_obj.is_active:
                raise VoucherValidationError(
                    f'Account "{account_obj.name} ({account_obj.code})" is inactive.'
                )

        total_debit += debit
        total_credit += credit
        if debit > 0:
            has_debit = True
        if credit > 0:
            has_credit = True

    if not has_debit or not has_credit:
        raise VoucherValidationError('A voucher must have at least one debit line and one credit line.')

    if total_debit != total_credit:
        raise VoucherValidationError(
            f'Voucher is not balanced: total debit Rs {total_debit} != total credit Rs {total_credit}.'
        )

    return total_debit


@transaction.atomic
def next_voucher_no():
    """Return the next sequential voucher number in a concurrency-safe way."""
    sequence, _ = DocumentSequence.objects.select_for_update().get_or_create(
        name=VOUCHER_NO_SEQUENCE,
        defaults={'last_value': _seed_last_value()},
    )
    sequence.last_value += 1
    sequence.save(update_fields=['last_value'])
    return f"{VOUCHER_NO_PREFIX}-{sequence.last_value:06d}"


def _seed_last_value():
    last = Voucher.objects.exclude(voucher_no='').order_by('id').last()
    if not last:
        return 0
    try:
        return int(str(last.voucher_no).replace(VOUCHER_NO_PREFIX + '-', '').strip())
    except ValueError:
        return last.id


def recompute_ledger(account, fiscal_year=None):
    """Recompute and persist the LedgerReport row for an account + fiscal year."""
    aggregates = VoucherItem.objects.filter(
        account=account,
        voucher__status='Posted',
    )
    if fiscal_year is not None:
        aggregates = aggregates.filter(voucher__fiscal_year=fiscal_year)

    from django.db.models import Sum
    agg = aggregates.aggregate(d=Sum('debit'), c=Sum('credit'))
    total_debit = agg['d'] or Decimal('0.00')
    total_credit = agg['c'] or Decimal('0.00')

    opening = account.opening_balance or Decimal('0.00')
    closing = opening + total_debit - total_credit

    report, _ = LedgerReport.objects.get_or_create(
        account=account,
        fiscal_year=fiscal_year,
        defaults={
            'opening_balance': opening,
            'total_debit': total_debit,
            'total_credit': total_credit,
            'closing_balance': closing,
        },
    )
    report.opening_balance = opening
    report.total_debit = total_debit
    report.total_credit = total_credit
    report.closing_balance = closing
    report.save()
    return report


def update_ledger_for_voucher(voucher):
    """Recompute ledger reports for every account touched by a voucher."""
    account_ids = voucher.items.values_list('account_id', flat=True).distinct()
    for account_id in account_ids:
        account = ChartOfAccount.objects.filter(pk=account_id).first()
        if account is not None:
            recompute_ledger(account, voucher.fiscal_year)


def post_voucher(voucher, approved_by=None):
    """Validate a voucher as balanced and mark it as Posted."""
    if voucher.status == 'Posted':
        raise VoucherValidationError('Voucher is already posted.')
    if voucher.status == 'Cancelled':
        raise VoucherValidationError('Cannot post a cancelled voucher.')
    if voucher.fiscal_year_id and voucher.fiscal_year.is_closed:
        raise VoucherValidationError(
            f'Fiscal year "{voucher.fiscal_year.name}" is closed. '
            'No ordinary posting is allowed into a closed period.'
        )

    items = list(voucher.items.values('account_id', 'debit', 'credit'))
    validate_voucher_items(items)

    voucher.total_amount = sum(
        (Decimal(i['debit']) for i in items), Decimal('0.00')
    )
    voucher.status = 'Posted'
    voucher.approved_by = approved_by
    voucher.save(update_fields=['total_amount', 'status', 'approved_by', 'updated_at'])

    update_ledger_for_voucher(voucher)
    return voucher


def reverse_voucher(voucher, created_by=None):
    """Create a reversing voucher for a posted voucher and cancel the original."""
    if voucher.status != 'Posted':
        raise VoucherValidationError('Only posted vouchers can be reversed.')

    original = voucher
    reversal = Voucher(
        voucher_type=original.voucher_type,
        date=original.date,
        date_bs=original.date_bs,
        fiscal_year=original.fiscal_year,
        description=f'Reversal of {original.voucher_no}: {original.description}',
        status='Posted',
        created_by=created_by,
        approved_by=created_by,
        ref_no=original.ref_no,
    )
    reversal.voucher_no = next_voucher_no()
    reversal.save()

    for item in original.items.all():
        VoucherItem.objects.create(
            voucher=reversal,
            account=item.account,
            debit=item.credit,
            credit=item.debit,
            narration=item.narration,
            student=item.student,
        )

    reversal.total_amount = sum(
        (Decimal(i.debit) for i in reversal.items.all()), Decimal('0.00')
    )
    reversal.save(update_fields=['total_amount'])

    original.status = 'Cancelled'
    original.save(update_fields=['status', 'updated_at'])

    update_ledger_for_voucher(reversal)
    update_ledger_for_voucher(original)

    return reversal
