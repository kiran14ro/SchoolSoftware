"""Payment services: concurrency-safe numbering and the deterministic
payment allocation engine shared by record/bulk_record/reverse.

Golden rules enforced here:
  - InvoiceItem.amount is historical truth; FeeStructure is NEVER re-read at
    payment time.
  - Carry-forward dues are only settled for the CURRENT session, oldest first.
  - Within the selected lines, cash is allocated oldest-due first (carry-forward
  dues, then non-monthly heads by ALLOCATION_PRIORITY, then monthly lines
  oldest month first), so any shortfall stays in the newest monthly charge.
  - Paying a NEWER line while an OLDER one is still open is ALLOWED, and the
    older dues stay outstanding untouched. A family that can only afford part
    of this month must still be able to pay this month; refusing would push
    them into arrears on a charge they did pay. The debt is preserved, not
    cleared: `fees.tests.ExactScenarioTests` pins this as "debt preservation".

  - Fine is attached to the MONTHLY line (not the first priority line), so
    any unpaid fine due also stays in monthly.
  - Discount reduces per-item net due (stored on InvoiceItem.discount).
  - Prior advance balance is consumed oldest-first BEFORE new cash, so an
    advance offsets the payable exactly once (never double-counted).
  - Leftover cash becomes a student Advance (never silently lost), and ONLY
    when cash received exceeds the total outstanding payable.
  - Every payment stores immutable per-line snapshots (gross / net /
    paid-before / due-after) so any receipt can later be reprinted with the
    exact numbers of that transaction.
  - The accounting equation is validated before anything is saved:
        cash_received + advance_consumed == total_applied + new_advance
    If it does not balance, NOTHING is saved.
"""
from decimal import Decimal, ROUND_HALF_UP

from django.db import transaction
from django.db.models import Max, Q

from apps.fees.money import (
    DISCOUNT_FIXED as _DT_FIXED,
    DISCOUNT_MIXED as _DT_MIXED,
    DISCOUNT_NONE as _DT_NONE,
    DISCOUNT_PERCENTAGE as _DT_PCT,
    BENEFIT_PLAIN as _BENEFIT_PLAIN,
    BENEFIT_TYPE_CHOICES as _BENEFIT_TYPE_CHOICES,
    pct_amount as _pct_amount,
    qr as _money_qr,
    validate_money as _validate_money,
    validate_pct as _validate_pct,
)

CENT = Decimal('0.01')
RUPEE = Decimal('1')

# Built once from the shared choices rather than a second list, so a benefit
# added in money.py appears on a receipt without anyone editing the payment app.
_BENEFIT_DISPLAY = {code: label for code, label in _BENEFIT_TYPE_CHOICES}


def _benefit_display(code):
    return _BENEFIT_DISPLAY.get(code or _BENEFIT_PLAIN, 'Discount')


def _d(value):
    return Decimal(value or 0)


def _q(value):
    return _d(value).quantize(CENT, rounding=ROUND_HALF_UP)


def _r(value):
    """Round to exact whole rupees — no paise in fee accounting."""
    return _d(value).quantize(RUPEE, rounding=ROUND_HALF_UP)


def next_document_no(name, prefix='', padding=6, seed_max=None):
    """Return the next number for a DocumentSequence, concurrency-safe.

    `seed_max` is an optional callable returning the current maximum numeric
    value so the first allocation continues existing manual numbering.
    """
    from apps.accounting.models import DocumentSequence
    with transaction.atomic():
        seq, created = DocumentSequence.objects.select_for_update().get_or_create(
            name=name, defaults={'last_value': 0}
        )
        if created and seed_max:
            seq.last_value = int(seed_max() or 0)
            seq.save(update_fields=['last_value'])
        seq.last_value += 1
        seq.save(update_fields=['last_value'])
        number = f"{seq.last_value:0{padding}d}"
        return f"{prefix}-{number}" if prefix else number


def next_payment_no():
    from .models import Payment
    return next_document_no(
        'payment', prefix='PAY',
        seed_max=lambda: Payment.objects.aggregate(m=Max('id'))['m'] or 0,
    )


def next_receipt_no(academic_year):
    from .models import Payment
    return next_document_no(
        'receipt:global', prefix='receipt-pay',
        seed_max=lambda: _last_global_receipt_seq(),
    )


def _last_receipt_seq(academic_year, year_name):
    from .models import Payment
    last = Payment.objects.filter(
        academic_year=academic_year,
        receipt_no__startswith=f'{year_name}-',
    ).order_by('id').last()
    if last:
        try:
            return int(last.receipt_no.split('-')[-1])
        except (IndexError, ValueError):
            pass
    return 0


def _last_global_receipt_seq():
    from .models import Payment
    last = Payment.objects.exclude(receipt_no='').order_by('id').last()
    if last:
        try:
            no = last.receipt_no
            if no.startswith('receipt-pay-'):
                return int(no.replace('receipt-pay-', ''))
            if no.startswith('PAY-'):
                return int(no.replace('PAY-', ''))
        except ValueError:
            pass
    return 0


ALLOCATION_PRIORITY = {
    'one_time': 0,
    'exam': 1,
    'late_fee': 2,
    'transport': 3,
    'computer_lab': 4,
    'library': 5,
    'monthly': 6,
}


def _month_idx(month):
    from apps.fees.models import NEPAL_MONTHS
    names = [m[0] for m in NEPAL_MONTHS]
    try:
        return names.index(month) if month else 99
    except ValueError:
        return 99


def _selected_invoice_items(student, academic_year, invoice_items, *, lock=False):
    """Resolve and validate the requested invoice items for this student.

    Returns (items, unknown_keys). Unknown keys are REPORTED (never silently
    dropped) so the caller can reject the payment with a clear error instead
    of mis-allocating the cash (e.g. dumping it into advance).

    `lock=True` is used by process_payment(): two cashiers paying the same
    student must not both read the same unpaid line and allocate it twice.
    """
    from apps.fees.models import InvoiceItem

    requested = [i for i in (invoice_items or []) if i.get('invoice_id')]
    if not requested:
        return [], []

    invoice_ids = [i['invoice_id'] for i in requested]
    rows = InvoiceItem.objects.filter(
        invoice_id__in=invoice_ids,
        invoice__student=student,
        invoice__academic_year=academic_year,
    ).select_related('fee_head', 'invoice')
    if lock:
        rows = rows.select_for_update()

    keyed = {}
    for item in rows:
        key = (item.invoice_id, item.fee_head_id, item.month or '')
        keyed.setdefault(key, item)

    result = []
    unknown = []
    seen = set()
    for i in requested:
        try:
            fee_head_id = int(i.get('fee_head_id') or 0)
        except (TypeError, ValueError):
            fee_head_id = 0
        key = (i['invoice_id'], fee_head_id, i.get('month') or '')
        if key in seen:
            continue
        seen.add(key)
        inv_item = keyed.get(key)
        if inv_item:
            result.append(inv_item)
        else:
            unknown.append({
                'invoice_id': i.get('invoice_id'),
                'fee_head_id': i.get('fee_head_id'),
                'month': i.get('month') or '',
            })
    return result, unknown


def _available_advance(student, academic_year):
    """Oldest-first advance pool for this student+session.

    Returns (total_available, pool) where pool is a mutable list of
    [record, available_amount]. Rows are locked for the transaction.
    """
    from apps.fees.models import AdvancePayment

    pool = []
    total = Decimal('0.00')
    records = AdvancePayment.objects.filter(
        student=student, academic_year=academic_year,
    ).select_for_update().order_by('date', 'id')
    for rec in records:
        left = _q(_d(rec.total_amount) - _d(rec.amount_used))
        if left > 0:
            pool.append([rec, left])
            total += left
    return _q(total), pool


def _take_advance(pool, want):
    """Consume up to `want` from the pool (oldest advance first).

    Returns (taken_total, [(record, taken), ...]) and persists amount_used.
    """
    taken = Decimal('0.00')
    used = []
    want = _q(want)
    while want > 0 and pool:
        rec, left = pool[0]
        take = _q(min(left, want))
        if take <= 0:
            break
        rec.amount_used = _q(_d(rec.amount_used) + take)
        rec.save(update_fields=['amount_used'])
        used.append((rec, take))
        taken += take
        want -= take
        left = _q(left - take)
        if left <= 0:
            pool.pop(0)
        else:
            pool[0][1] = left
    return _q(taken), used


def _settle_carry_forward(student, academic_year, cash, advance_pool):
    """Settle current-session carry-forward dues (oldest first).

    `cash` is the cash still available; `advance_pool` is the mutable pool
    from _available_advance. Prior advance is applied first, then cash.

    Returns (cash_used, advance_used, rows, advance_usage_rows) where each
    settlement row is (carry_forward_due, settled_total, cash_part,
    advance_part, due_before, due_after) and each advance usage row is the
    (record, taken) pair returned by _take_advance. The usage rows MUST be
    saved as AdvanceUsage records; otherwise reversing this payment restores
    the carry-forward but silently loses the advance balance it consumed.
    """
    from apps.fees.models import CarryForwardDue

    rows = []
    advance_usage_rows = []
    cash_used = Decimal('0.00')
    advance_used = Decimal('0.00')
    cash = _q(cash)
    if cash <= 0 and not advance_pool:
        return Decimal('0.00'), Decimal('0.00'), rows, advance_usage_rows

    dues = CarryForwardDue.objects.filter(
        student=student,
        to_academic_year=academic_year,
        is_fully_settled=False,
    ).select_related('fee_head').select_for_update().order_by(
        'from_academic_year__start_date', 'created_at'
    )

    for cf in dues:
        due_before = _q(_d(cf.due_amount) - _d(cf.amount_settled))
        if due_before <= 0:
            continue
        adv_take, adv_used_rows = _take_advance(advance_pool, due_before)
        advance_usage_rows.extend(adv_used_rows)
        cash_take = _q(min(due_before - adv_take, cash)) if cash > 0 else Decimal('0.00')
        settled = _q(adv_take + cash_take)
        if settled <= 0:
            continue
        cf.amount_settled = _q(_d(cf.amount_settled) + settled)
        cf.is_fully_settled = _d(cf.amount_settled) >= _d(cf.due_amount)
        cf.save(update_fields=['amount_settled', 'is_fully_settled'])
        due_after = _q(_d(cf.due_amount) - _d(cf.amount_settled))
        cash -= cash_take
        cash_used += cash_take
        advance_used += adv_take
        rows.append((cf, settled, cash_take, adv_take, due_before, due_after))
        if cash <= 0 and not advance_pool:
            break

    return _q(cash_used), _q(advance_used), rows, advance_usage_rows


def _allocate_discount(inv_items, discount_total):
    """Distribute discount across items proportionally to their net due.

    Returns {invoice_item_id: discount_amount}. Discount is capped at total
    net due so no line goes negative. All shares are exact whole rupees.
    """
    allocation = {}
    discount_total = _r(discount_total)
    if discount_total <= 0:
        return allocation

    eligible = []
    total_net = Decimal('0')
    for item in inv_items:
        net = _r(item.net_amount - _d(item.amount_paid))
        if net > 0:
            eligible.append((item, net))
            total_net += net

    if not eligible or total_net <= 0:
        return allocation

    if discount_total > total_net:
        discount_total = total_net

    remaining = discount_total
    for idx, (item, net) in enumerate(eligible):
        if idx == len(eligible) - 1:
            share = remaining
        else:
            share = _r(net / total_net * discount_total)
        if share > 0:
            allocation[item.id] = share
            remaining -= share
    return allocation


@transaction.atomic
def process_payment(*, student, academic_year, amount, payment_mode, date,
                    date_bs='', discount=0, fine=0, invoice_items=None,
                    transaction_id='', remarks='', user=None, idempotency_key=None,
                    discount_pct=None, discount_fixed=None):
    """Record a payment with fully deterministic allocation.

    BACKEND AUTHORITY: the frontend only sends WHAT was chosen (lines +
    discount basis: percentage rate and/or fixed amount + fine). Every rupee
    of discount/fine/net/due/advance is recomputed here from authoritative
    database state — frontend-submitted totals are never trusted.

    Discount inputs (new authoritative path): pass discount_pct (0..100)
    and/or discount_fixed (>= 0). When either is provided (not None), the
    legacy `discount` total is ignored and amounts are derived per line:
    percentage shares first (rounded per line, whole rupees), then the fixed
    remainder distributed proportionally. Each line's share keeps its basis
    snapshot (discount_type/value) for receipts. Legacy callers may keep
    passing `discount` (treated as a fixed-amount total).

    Allocation order (oldest due first): carry-forward dues (oldest session
    first), then selected invoice lines (non-monthly heads first, monthly
    lines oldest month first). Prior advance balance is consumed before new
    cash. Leftover cash becomes advance ONLY if it exceeds the outstanding.

    Raises ValueError (nothing is saved) when the request is invalid or the
    accounting equation does not balance:
        cash_received + advance_consumed == total_applied + new_advance

    Returns a dict with keys: payment, carry_forward_settled,
    current_session_paid, advance_created, advance_consumed, allocation
    (per-line detail), duplicate (True when an idempotent replay occurred).
    """
    from .models import Payment, PaymentItem, PaymentCarryForwardSettlement
    from apps.fees.models import AdvancePayment, AdvanceUsage
    from apps.fees.services import refresh_invoice_status, ledger_entry

    # Validated parsing (NaN/Infinity/strings raise ValueError -> HTTP 400,
    # never a 500 from Decimal internals).
    amount = _money_qr(_validate_money(amount, 'amount', allow_zero=False))
    fine = _money_qr(_validate_money(fine, 'fine'))

    new_discount_path = discount_pct is not None or discount_fixed is not None
    if new_discount_path:
        pct_rate = _validate_pct(discount_pct if discount_pct is not None else 0)
        fixed_input = _money_qr(_validate_money(
            discount_fixed if discount_fixed is not None else 0, 'discount_fixed'))
        discount = Decimal('0.00')
    else:
        pct_rate = Decimal('0')
        fixed_input = Decimal('0.00')
        discount = _money_qr(_validate_money(discount, 'discount'))

    key = (idempotency_key or '').strip() or None
    if key:
        existing = Payment.objects.filter(idempotency_key=key).first()
        if existing is not None:
            return _existing_payment_result(existing)

    # Lock the live invoice balances BEFORE reading amount_paid for allocation.
    # process_payment is atomic, but without row locks two concurrent payments
    # could each see the same unpaid line and both settle it.
    inv_items, unknown_items = _selected_invoice_items(
        student, academic_year, invoice_items, lock=True,
    )
    if unknown_items:
        details = ', '.join(
            f"invoice={u['invoice_id']} head={u['fee_head_id']} month={u['month'] or '-'}"
            for u in unknown_items[:5]
        )
        raise ValueError(
            'Unknown invoice items (not part of this student/session '
            'charges): ' + details
            + '. Refresh the fee screen and select valid dues.'
        )
    # A fine is attached to a monthly invoice line. With no selected line the
    # old code still saved payment.fine while creating no ledger/allocation for
    # it, so the receipt reported money that existed nowhere.
    if fine > 0 and not inv_items:
        raise ValueError('Fine requires at least one selected invoice charge.')

    def _line_net_due(it):
        return _r(max(_r(it.net_amount - _d(it.amount_paid)), Decimal('0')))

    _net_due_total = _r(sum((_line_net_due(it) for it in inv_items), Decimal('0')))

    # Per-line discount basis snapshots for this payment. InvoiceItem keeps
    # the LAST applied basis; PaymentItem keeps THIS payment's basis forever.
    prev_basis = {it.id: (it.discount_type, _q(it.discount_value)) for it in inv_items}
    line_pct_part = {}
    line_basis = {}

    if new_discount_path:
        # --- aggregate percentage computation -----------------------------
        # Compute % on the TOTAL net due (not per-line), then allocate the
        # aggregate amount proportionally across lines. This matches user
        # expectation: 50% of Rs 484 = Rs 242, not Rs 245 from per-line
        # rounding.
        total_net_due_for_pct = _r(sum(
            (_line_net_due(it) for it in inv_items), Decimal('0')))
        total_pct_share = _pct_amount(total_net_due_for_pct, pct_rate) if pct_rate > 0 else Decimal('0')
        discount_map = _allocate_discount(inv_items, total_pct_share)
        for inv_item in inv_items:
            alloc = discount_map.get(inv_item.id, Decimal('0.00'))
            line_pct_part[inv_item.id] = _q(alloc)
            if alloc > 0:
                inv_item.discount = _q(_d(inv_item.discount) + alloc)
                inv_item.discount_type = _DT_PCT
                inv_item.discount_value = _q(pct_rate)
                inv_item.save(update_fields=['discount', 'discount_type', 'discount_value'])
        fixed_remaining = _r(sum(
            (_line_net_due(it) for it in inv_items), Decimal('0')))
        if fixed_input > fixed_remaining:
            raise ValueError(
                f'Discount Rs {fixed_input} exceeds the billable due Rs {fixed_remaining}.'
            )
        discount_map = _allocate_discount(inv_items, fixed_input)
        for inv_item in inv_items:
            alloc = discount_map.get(inv_item.id, Decimal('0.00'))
            pct_part = line_pct_part.get(inv_item.id, Decimal('0.00'))
            total_share = _q(pct_part + alloc)
            if alloc > 0:
                inv_item.discount = _q(_d(inv_item.discount) + alloc)
                if pct_part > 0:
                    inv_item.discount_type = _DT_MIXED
                    inv_item.discount_value = Decimal('0.00')
                else:
                    inv_item.discount_type = _DT_FIXED
                    inv_item.discount_value = _q(alloc)
                inv_item.save(update_fields=['discount', 'discount_type', 'discount_value'])
            if total_share > 0:
                if pct_part > 0 and alloc > 0:
                    line_basis[inv_item.id] = (_DT_MIXED, Decimal('0.00'), total_share)
                elif pct_part > 0:
                    line_basis[inv_item.id] = (_DT_PCT, _q(pct_rate), total_share)
                else:
                    line_basis[inv_item.id] = (_DT_FIXED, _q(alloc), total_share)
        discount = _q(sum((v[2] for v in line_basis.values()), Decimal('0.00')))
        # Downstream (allocation + undo) works on TOTAL per-line shares.
        discount_map = {iid: v[2] for iid, v in line_basis.items()}
    else:
        # --- legacy fixed-total path (unchanged behavior) ------------------
        if discount > 0 and inv_items:
            if discount > _net_due_total:
                raise ValueError(
                    f'Discount Rs {discount} exceeds the billable due Rs {_net_due_total}.'
                )
        discount_map = _allocate_discount(inv_items, discount)
        for inv_item in inv_items:
            alloc = discount_map.get(inv_item.id)
            if alloc:
                inv_item.discount = _q(_d(inv_item.discount) + alloc)
                inv_item.discount_type = _DT_FIXED
                inv_item.discount_value = _q(alloc)
                inv_item.save(update_fields=['discount', 'discount_type', 'discount_value'])
                line_basis[inv_item.id] = (_DT_FIXED, _q(alloc), _q(alloc))

    # --- fine: a real charge added to the MONTHLY line -------------------
    # (so any unpaid fine due stays in monthly, never in other fee heads)
    fine_target = None
    fine_remaining = Decimal('0.00')
    if fine > 0 and inv_items:
        fine_target = sorted(inv_items, key=lambda it: (
            0 if it.fee_head.condition == 'monthly' else 1,
            ALLOCATION_PRIORITY.get(it.fee_head.condition, 5),
            _month_idx(it.month),
        ))[0]
        fine_target.fine = _q(_d(fine_target.fine) + fine)
        fine_target.save(update_fields=['fine'])
        fine_remaining = fine

    # --- purchasing power: new cash + prior advance (oldest first) --------
    # Advance is consumed before cash so a stored advance offsets the payable
    # exactly once (it can never double-count in later due calculations).
    advance_available, advance_pool = _available_advance(student, academic_year)
    # Every slice of prior advance consumed by THIS payment (invoice lines and
    # carry-forward settlements) goes into one audit trail so reversal restores
    # all of it. Keyed by advance record id to merge multiple slices safely.
    advance_usages = {}

    # --- allocate: carry-forward oldest-first, then invoice lines -----------
    # Monthly is paid LAST (highest number in ALLOCATION_PRIORITY), so any
    # shortfall / remaining due stays in the newest monthly charge.
    cf_cash_used, cf_adv_used, cf_rows, cf_adv_usages = _settle_carry_forward(
        student, academic_year, amount, advance_pool
    )
    for rec, taken in cf_adv_usages:
        advance_usages[rec.id] = [
            rec, _q(_d(advance_usages.get(rec.id, [None, Decimal('0.00')])[1]) + taken)
        ]

    ordered = sorted(inv_items, key=lambda it: (
        ALLOCATION_PRIORITY.get(it.fee_head.condition, 5),
        _month_idx(it.month),
    ))

    payment_items_to_create = []
    affected_invoices = set()
    paid_item_ids = set()
    current_cash_paid = Decimal('0.00')
    current_adv_applied = Decimal('0.00')
    current_session_paid = Decimal('0.00')
    cash_remaining = _q(amount - cf_cash_used)
    allocation_detail = []
    for cf, pay_cf, cash_part, adv_part, due_before, due_after in cf_rows:
        allocation_detail.append({
            'source': 'carry_forward',
            'fee_head_name': (cf.fee_head_name or (cf.fee_head.name if cf.fee_head else '')),
            'month': cf.month or '',
            'from_session': cf.from_academic_year.name if cf.from_academic_year else '',
            'gross': due_before,
            'discount': Decimal('0.00'),
            'fine': Decimal('0.00'),
            'amount': cash_part,
            'advance_amount': adv_part,
            'cash_paid': cash_part,
            'paid_before': _q(_d(cf.due_amount) - due_before),
            'net': due_before,
            'due_after': due_after,
        })

    for inv_item in ordered:
        # Matches InvoiceItem.net_amount. `fine_waived` MUST be subtracted here:
        # leaving it out asks the parent for the penalty the school agreed not to
        # collect, so a waived fine would be billed in full at the counter.
        net_now = _q(_d(inv_item.amount) - _d(inv_item.discount)
                     + _d(inv_item.fine) - _d(getattr(inv_item, 'fine_waived', 0) or 0))
        net_due = _q(net_now - _d(inv_item.amount_paid))
        if net_due <= 0:
            # Fully settled by THIS payment's discount (e.g. 100% waiver):
            # leave a zero-cash trail row so the granted discount is
            # recorded on the payment + receipt instead of being undone.
            # Lines already settled before (no new share) are skipped.
            _trail_share = discount_map.get(inv_item.id, Decimal('0.00'))
            if _trail_share > 0:
                _tbasis = line_basis.get(inv_item.id, (_DT_FIXED, Decimal('0.00'), Decimal('0.00')))
                payment_items_to_create.append({
                    'invoice_id': inv_item.invoice_id,
                    'fee_head_id': inv_item.fee_head_id,
                    'amount': Decimal('0.00'),
                    'discount': _q(_trail_share),
                    'discount_type': _tbasis[0],
                    'discount_value': _q(_tbasis[1]),
                    'fine': Decimal('0.00'),
                    'fine_added': Decimal('0.00'),
                    'month': inv_item.month or '',
                    'gross_amount': _q(_d(inv_item.amount)),
                    'net_payable': net_now,
                    'paid_before': _q(_d(inv_item.amount_paid)),
                    'due_after': Decimal('0.00'),
                    'advance_amount': Decimal('0.00'),
                    'line_discount': _q(_d(inv_item.discount)),
                    'line_fine': _q(_d(inv_item.fine)),
                    'benefit_type': getattr(inv_item, 'benefit_type', '') or '',
                    'benefit_label': getattr(inv_item, 'benefit_label', '') or '',
                    'fine_waived': _q(_d(getattr(inv_item, 'fine_waived', 0) or 0)),
                })
                allocation_detail.append({
                    'source': 'current',
                    'invoice_id': inv_item.invoice_id,
                    'invoice_no': inv_item.invoice.invoice_no,
                    'fee_head_id': inv_item.fee_head_id,
                    'fee_head_name': inv_item.fee_head.name,
                    'label': inv_item.description or '',
                    'month': inv_item.month or '',
                    'gross': _q(_d(inv_item.amount)),
                    'discount': _q(_trail_share),
                    'discount_type': _tbasis[0],
                    'discount_value': _q(_tbasis[1]),
                    'fine': Decimal('0.00'),
                    'amount': Decimal('0.00'),
                    'advance_amount': Decimal('0.00'),
                    'cash_paid': Decimal('0.00'),
                    'paid_before': _q(_d(inv_item.amount_paid)),
                    'paid_total': _d(inv_item.amount_paid),
                    'net': net_now,
                    'due_after': Decimal('0.00'),
                })
                paid_item_ids.add(inv_item.id)
                affected_invoices.add(inv_item.invoice_id)
            continue
        paid_before = _q(_d(inv_item.amount_paid))
        gross = _q(_d(inv_item.amount))

        # Prior advance covers the base due; the NEW fine added by this very
        # payment is always covered by fresh cash (keeps base/fine split exact
        # for income accounting).
        is_fine_line = fine_target is not None and inv_item.id == fine_target.id
        adv_cap = _q(max(net_due - fine, Decimal('0.00'))) if (is_fine_line and fine > 0) else net_due
        adv_take, adv_used_rows = _take_advance(advance_pool, adv_cap)
        for rec, taken in adv_used_rows:
            advance_usages[rec.id] = [rec, _q(_d(advance_usages.get(rec.id, [None, Decimal('0.00')])[1]) + taken)]

        cash_take = _q(min(net_due - adv_take, cash_remaining)) if cash_remaining > 0 else Decimal('0.00')
        paid_now = _q(adv_take + cash_take)
        # The fine target line must leave a PaymentItem trail even when this
        # payment covers NOTHING on it: the fine was still added to the
        # invoice line above, and reversal needs the row to remove it fully.
        # (Otherwise the uncovered fine would stick on the bill forever.)
        if paid_now <= 0 and not (is_fine_line and fine > 0):
            continue

        fine_portion = Decimal('0.00')
        if fine_remaining > 0 and is_fine_line:
            fine_portion = _q(min(fine_remaining, cash_take))
            fine_remaining -= fine_portion

        base_cash_paid = _q(cash_take - fine_portion)
        disc_portion = discount_map.get(inv_item.id, Decimal('0.00')) if paid_now > 0 else Decimal('0.00')
        # Snapshot basis for receipts ("10% (Rs.160)" vs "Rs.160").
        _share_basis = line_basis.get(inv_item.id, (_DT_NONE, Decimal('0.00'), Decimal('0.00')))
        pi_dtype, pi_dvalue = (_share_basis[0], _q(_share_basis[1])) if disc_portion > 0 else (_DT_NONE, Decimal('0.00'))

        inv_item.amount_paid = _q(paid_before + paid_now)
        inv_item.save(update_fields=['amount_paid'])
        due_after = _q(max(net_now - _d(inv_item.amount_paid), Decimal('0.00')))
        if due_after < 0:
            raise ValueError('Allocation error: line due became negative.')

        payment_items_to_create.append({
            'invoice_id': inv_item.invoice_id,
            'fee_head_id': inv_item.fee_head_id,
            'amount': base_cash_paid,
            'discount': disc_portion,
            'discount_type': pi_dtype,
            'discount_value': pi_dvalue,
            'fine': fine_portion,
            # Full fine THIS payment added to the line (reversal removes all
            # of it, not just the cash-covered portion above).
            'fine_added': _q(fine) if is_fine_line else Decimal('0.00'),
            'month': inv_item.month or '',
            'gross_amount': gross,
            'net_payable': net_now,
            'paid_before': paid_before,
            'due_after': due_after,
            'advance_amount': adv_take,
            # The line's TOTAL discount and fine, not this payment's share of
            # them. `discount`/`fine` above are only what this transaction
            # applied; the receipt has to describe the whole charge.
            'line_discount': _q(_d(inv_item.discount)),
            'line_fine': _q(_d(inv_item.fine)),
            # Benefit identity and waiver copied onto the payment so a reprint
            # reads the same years later even if the invoice line has since been
            # resynced or the benefit withdrawn.
            'benefit_type': getattr(inv_item, 'benefit_type', '') or '',
            'benefit_label': getattr(inv_item, 'benefit_label', '') or '',
            'fine_waived': _q(_d(getattr(inv_item, 'fine_waived', 0) or 0)),
        })
        allocation_detail.append({
            'source': 'current',
            'invoice_id': inv_item.invoice_id,
            'invoice_no': inv_item.invoice.invoice_no,
            'fee_head_id': inv_item.fee_head_id,
            'fee_head_name': inv_item.fee_head.name,
            'label': inv_item.description or '',
            'month': inv_item.month or '',
            'gross': gross,
            'discount': disc_portion,
            'discount_type': pi_dtype,
            'discount_value': pi_dvalue,
            'fine': fine_portion,
            'amount': base_cash_paid,
            'advance_amount': adv_take,
            'cash_paid': _q(base_cash_paid + fine_portion),
            'paid_before': paid_before,
            'paid_total': _d(inv_item.amount_paid),
            'net': net_now,
            'due_after': due_after,
        })
        current_cash_paid += cash_take
        current_adv_applied += adv_take
        current_session_paid += paid_now
        cash_remaining = _q(cash_remaining - cash_take)
        # Zero-only fine-trail rows count as UNPAID for discount purposes:
        # their discount share is still undone below, matching
        # PaymentItem.discount = 0 recorded above.
        if paid_now > 0:
            paid_item_ids.add(inv_item.id)
        affected_invoices.add(inv_item.invoice_id)

    # --- undo discount granted to lines that received NOTHING in this payment
    # (cash or advance). Otherwise the student keeps a free discount meant for
    # this payment. The line's discount BASIS snapshot is restored as well.
    for inv_item in inv_items:
        if inv_item.id in paid_item_ids:
            continue
        alloc = discount_map.get(inv_item.id)
        if alloc:
            inv_item.discount = _q(max(_d(inv_item.discount) - alloc, Decimal('0.00')))
            old_type, old_value = prev_basis.get(inv_item.id, (_DT_FIXED, Decimal('0.00')))
            inv_item.discount_type = old_type
            inv_item.discount_value = _q(old_value)
            inv_item.save(update_fields=['discount', 'discount_type', 'discount_value'])

    # --- leftover cash becomes student advance (ONLY the excess) -----------
    # Advance exists ONLY when cash received exceeds the total outstanding
    # payable selected+settled in this transaction.
    cf_settled_total = _q(cf_cash_used + cf_adv_used)
    advance_consumed = _q(cf_adv_used + current_adv_applied)
    cash_used_total = _q(cf_cash_used + current_cash_paid)
    applied_total = _q(cf_settled_total + current_session_paid)
    leftover = _q(cash_remaining)
    if leftover < 0:
        raise ValueError('Allocation error: over-allocated cash.')

    # --- accounting equation validation (before ANYTHING is saved) ---------
    #   cash_received + advance_consumed == total_applied + new_advance
    if _q(cash_used_total + leftover) != amount:
        raise ValueError('Allocation error: cash split does not balance.')
    if _q(applied_total + leftover) != _q(amount + advance_consumed):
        raise ValueError('Allocation error: payment does not balance.')

    applied_discount = _q(sum(
        (pi['discount'] for pi in payment_items_to_create), Decimal('0.00')
    ))

    payment = Payment.objects.create(
        student=student,
        academic_year=academic_year,
        date=date,
        date_bs=date_bs,
        amount=amount,
        payment_mode=payment_mode,
        transaction_id=transaction_id or '',
        discount=applied_discount,
        discount_pct=_q(pct_rate) if new_discount_path else Decimal('0.00'),
        discount_fixed=_q(fixed_input) if new_discount_path else Decimal('0.00'),
        fine=_q(fine - fine_remaining),
        advance=leftover,
        advance_consumed=advance_consumed,
        idempotency_key=key,
        remarks=remarks or '',
        received_by=user,
    )

    advance_created = None
    if leftover > 0:
        advance_created = AdvancePayment.objects.create(
            student=student,
            academic_year=academic_year,
            date=date,
            date_bs=date_bs,
            payment_method=payment_mode,
            total_amount=leftover,
            amount_used=Decimal('0.00'),
            payment=payment,
        )

    for rec, taken in advance_usages.values():
        AdvanceUsage.objects.create(payment=payment, advance=rec, amount=taken)

    for pi in payment_items_to_create:
        PaymentItem.objects.create(payment=payment, **pi)

    for cf, pay_cf, cash_part, adv_part, due_before, due_after in cf_rows:
        PaymentCarryForwardSettlement.objects.create(
            payment=payment, carry_forward_due=cf, amount=pay_cf,
            due_before=due_before, due_after=due_after,
            advance_amount=adv_part,
        )

    # --- ledger + invoice status -------------------------------------------
    # Ledger credits the TOTAL applied per line (cash + consumed advance),
    # because both settle the student's dues.
    for pi in payment.items.select_related('fee_head'):
        # Fine-trail rows with zero application earn/post nothing.
        if _q(_d(pi.amount) + _d(pi.advance_amount) + _d(pi.fine)) <= 0:
            continue
        ledger_entry(
            student, academic_year, 'payment', payment.payment_no,
            payment.date, date_bs,
            f"Fee payment - {pi.fee_head.name}" + (f" ({pi.month})" if pi.month else ''),
            credit=_q(pi.amount + _d(pi.advance_amount) + pi.fine),
            payment=payment, invoice=pi.invoice,
        )
    for cf, pay_cf, _cash_part, _adv_part, _due_before, _due_after in cf_rows:
        ledger_entry(
            student, academic_year, 'payment', payment.payment_no,
            payment.date, date_bs,
            f"Carry-forward settlement - {cf.fee_head_name or cf.fee_head.name}",
            credit=pay_cf, payment=payment,
        )
    if advance_created:
        ledger_entry(
            student, academic_year, 'advance', payment.payment_no,
            payment.date, date_bs, 'Advance payment (leftover)',
            credit=leftover, payment=payment,
        )

    for inv_id in affected_invoices:
        from apps.fees.models import Invoice
        invoice = Invoice.objects.get(id=inv_id)
        refresh_invoice_status(invoice, payment_date=payment.date)

    # --- accounting integration: system income + posted Receipt voucher ---
    # Fully inside the atomic block: if income/voucher posting fails, the
    # whole payment rolls back (all-or-none, never half-saved finances).
    from apps.income.services import record_fee_payment_income
    record_fee_payment_income(payment, user=user)

    return {
        'payment': payment,
        'carry_forward_settled': cf_settled_total,
        'current_session_paid': current_session_paid,
        'advance_created': advance_created,
        'advance_consumed': advance_consumed,
        'allocation': allocation_detail,
        'duplicate': False,
    }


def _existing_payment_result(payment):
    """Rebuild the process_payment result dict for an idempotent replay."""
    from apps.fees.models import AdvancePayment

    allocation = []
    cf_total = Decimal('0.00')
    for s in payment.cf_settlements.select_related(
        'carry_forward_due', 'carry_forward_due__fee_head'
    ).all():
        cf = s.carry_forward_due
        cf_total += _d(s.amount)
        settled_before = (
            _q(_d(cf.due_amount) - _d(s.due_before))
            if s.due_before is not None else None
        )
        allocation.append({
            'source': 'carry_forward',
            'fee_head_name': (cf.fee_head_name or (cf.fee_head.name if cf.fee_head else '')),
            'month': cf.month or '',
            'gross': _d(cf.due_amount),
            'discount': Decimal('0.00'),
            'fine': Decimal('0.00'),
            'amount': _q(_d(s.amount) - _d(s.advance_amount)),
            'advance_amount': _d(s.advance_amount),
            'cash_paid': _q(_d(s.amount) - _d(s.advance_amount)),
            'paid_before': settled_before,
            'net': _d(cf.due_amount),
            'due_after': s.due_after,
        })
    current_total = Decimal('0.00')
    for pi in payment.items.select_related('fee_head', 'invoice').all():
        current_total += _d(pi.amount) + _d(pi.advance_amount) + _d(pi.fine)
        allocation.append({
            'source': 'current',
            'invoice_id': pi.invoice_id,
            'invoice_no': pi.invoice.invoice_no if pi.invoice else '',
            'fee_head_id': pi.fee_head_id,
            'fee_head_name': pi.fee_head.name if pi.fee_head else '',
            'month': pi.month or '',
            'gross': pi.gross_amount,
            'discount': _d(pi.discount),
            'discount_type': getattr(pi, 'discount_type', None) or _DT_FIXED,
            'discount_value': _d(getattr(pi, 'discount_value', 0) or 0),
            'amount': _d(pi.amount),
            'advance_amount': _d(pi.advance_amount),
            'cash_paid': _q(_d(pi.amount) + _d(pi.fine)),
            'paid_before': pi.paid_before,
            'net': pi.net_payable,
            'due_after': pi.due_after,
        })
    advance_created = AdvancePayment.objects.filter(payment=payment).first()
    return {
        'payment': payment,
        'carry_forward_settled': _q(cf_total),
        'current_session_paid': _q(current_total),
        'advance_created': advance_created,
        'advance_consumed': _d(payment.advance_consumed),
        'allocation': allocation,
        'duplicate': True,
    }


@transaction.atomic
def reverse_payment(payment, user=None, remarks=''):
    """Reverse a payment exactly: undo CF settlements, line allocations,
    advances and invoice status, keeping the Payment row for audit."""
    from .models import PaymentItem, PaymentCarryForwardSettlement
    from apps.fees.models import Invoice, InvoiceItem, AdvancePayment, Refund, RefundPaymentItem
    from apps.fees.services import refresh_invoice_status, ledger_entry, void_refund

    if payment.status == 'Reversed':
        raise ValueError('Payment is already reversed.')

    payment_items = list(payment.items.select_related('invoice').all())
    cf_settlements = list(payment.cf_settlements.select_related('carry_forward_due').all())
    affected_invoice_ids = [pi.invoice_id for pi in payment_items]

    # --- refunds drawn from THIS payment are void too ---
    # Only refunds exclusively tied to this payment are deleted; refunds
    # shared with other payments stay valid against those payments.
    linked_refund_ids = set(
        RefundPaymentItem.objects.filter(payment=payment)
        .values_list('refund_id', flat=True)
    ) | set(
        Refund.objects.filter(payment=payment).values_list('id', flat=True)
    )
    refunds_deleted = 0
    for rid in sorted(linked_refund_ids):
        try:
            ref = Refund.objects.get(pk=rid)
        except Refund.DoesNotExist:
            continue
        other = set(
            RefundPaymentItem.objects.filter(refund=ref).exclude(payment=payment)
            .values_list('payment_id', flat=True))
        if ref.payment_id not in (None, payment.id):
            other.add(ref.payment_id)
        if other:
            continue
        # un-refund first: put the money back onto the invoice lines so the
        # allocation undo below lands on the correct balances
        restored, inv = void_refund(ref)
        ref_no = ref.refund_no or f'REFUND-{rid}'
        refunds_deleted += 1
        ledger_entry(
            payment.student, payment.academic_year, 'refund_reversal',
            f"REV-{payment.payment_no}", payment.date, payment.date_bs,
            f"Refund {ref_no} void - payment reversed",
            credit=restored, payment=payment, invoice=inv,
        )

    # Reverse advance consumption FIRST: restore the exact advance balances
    # this payment consumed (via the AdvanceUsage audit trail).
    for usage in payment.advance_usages.select_related('advance').all():
        adv = usage.advance
        adv.amount_used = _q(max(
            _d(adv.amount_used) - _d(usage.amount), Decimal('0.00')
        ))
        adv.save(update_fields=['amount_used'])
    payment.advance_usages.all().delete()

    # Reverse carry-forward settlements exactly
    for settlement in cf_settlements:
        cf = settlement.carry_forward_due
        cf.amount_settled = _q(max(
            _d(cf.amount_settled) - _d(settlement.amount), Decimal('0.00')
        ))
        cf.is_fully_settled = _d(cf.amount_settled) >= _d(cf.due_amount)
        cf.save(update_fields=['amount_settled', 'is_fully_settled'])

    # Reverse per-line cash + advance + discount + fine allocations.
    # (Snapshots on the PaymentItems are historical truth and are kept.)
    for pi in payment_items:
        # One-time lines (admission, exam, library …) are stored with
        # month='' — an empty string, NOT NULL. `month__isnull=True` matched
        # neither, so reversing a payment rolled every monthly line back but
        # left one-time fees still marked paid: the student then appeared to
        # have paid money no live payment covers, and the fee screens showed
        # a lower due than the family actually owed.
        if pi.month:
            inv_item = InvoiceItem.objects.filter(
                invoice=pi.invoice, fee_head_id=pi.fee_head_id, month=pi.month,
            ).first()
        else:
            inv_item = InvoiceItem.objects.filter(
                invoice=pi.invoice, fee_head_id=pi.fee_head_id,
            ).filter(Q(month='') | Q(month__isnull=True)).first()
        if inv_item:
            inv_item.amount_paid = _q(max(
                _d(inv_item.amount_paid) - (_d(pi.amount) + _d(pi.advance_amount) + _d(pi.fine)),
                Decimal('0.00'),
            ))
            inv_item.discount = _q(max(_d(inv_item.discount) - _d(pi.discount), Decimal('0.00')))
            # A line left with zero discount keeps no stale basis snapshot
            # (e.g. 'percentage'/10 from a reversed payment with amount 0).
            if _d(inv_item.discount) <= 0:
                inv_item.discount_type = _DT_FIXED
                inv_item.discount_value = Decimal('0.00')
            # Remove the FULL fine this payment added to the line
            # (fine_added), not just the cash-covered portion (pi.fine) —
            # otherwise the uncovered remainder would stick on the bill
            # forever. Rows predating fine_added fall back to pi.fine.
            fine_to_remove = _d(pi.fine_added) if _d(pi.fine_added) > 0 else _d(pi.fine)
            inv_item.fine = _q(max(_d(inv_item.fine) - fine_to_remove, Decimal('0.00')))
            inv_item.save(update_fields=['amount_paid', 'discount', 'discount_type', 'discount_value', 'fine'])

    # Reverse advance (only the advance created by THIS payment, if linked).
    # If a later payment already consumed it, reversal is blocked: unwinding
    # would corrupt the later payment's balances.
    if _d(payment.advance) > 0:
        linked = AdvancePayment.objects.filter(
            student=payment.student,
            academic_year=payment.academic_year,
            payment=payment,
        )
        consumed = linked.filter(amount_used__gt=0)
        if consumed.exists():
            raise ValueError(
                'Cannot reverse: the advance created by this payment has '
                'already been used by a later payment. Reverse the later '
                'payment(s) first.'
            )
        if linked.exists():
            linked.delete()
        else:
            # Legacy rows have no `payment` link. Never delete an advance that
            # has been used (or is still recorded as used) — a later payment's
            # balance depends on it. Leaving an unmatched advance in place is
            # safer than silently corrupting that later payment.
            legacy = AdvancePayment.objects.filter(
                student=payment.student,
                academic_year=payment.academic_year,
                total_amount=_q(payment.advance),
                amount_used=Decimal('0.00'),
            ).exclude(usages__isnull=False).order_by('id').first()
            if legacy:
                legacy.delete()

    # Ledger reversal entries
    from django.utils import timezone
    for pi in payment_items:
        ledger_entry(
            payment.student, payment.academic_year, 'payment_reversal',
            payment.payment_no, payment.date, payment.date_bs,
            f"Reversal - {pi.fee_head.name}" + (f" ({pi.month})" if pi.month else ''),
            debit=_q(_d(pi.amount) + _d(pi.advance_amount) + _d(pi.fine)),
            payment=payment, invoice=pi.invoice,
        )
    for settlement in cf_settlements:
        cf = settlement.carry_forward_due
        ledger_entry(
            payment.student, payment.academic_year, 'payment_reversal',
            payment.payment_no, payment.date, payment.date_bs,
            f"Reversal - carry-forward {cf.fee_head_name or cf.fee_head.name}",
            debit=_d(settlement.amount), payment=payment,
        )
    if _d(payment.advance) > 0:
        ledger_entry(
            payment.student, payment.academic_year, 'payment_reversal',
            payment.payment_no, payment.date, payment.date_bs,
            'Reversal - advance payment', debit=_d(payment.advance), payment=payment,
        )

    # Keep the PaymentItem / PaymentCarryForwardSettlement snapshot rows:
    # they are the immutable per-line record this transaction touched (see
    # golden rule "any receipt can later be reprinted with the exact numbers
    # of that transaction"). The live InvoiceItem balances were already rolled
    # back above, so retaining the snapshots only affects history/reprint —
    # deleting them would make reprinting this payment show an empty receipt.
    payment.status = 'Reversed'
    payment.is_reversed = True
    payment.reversed_at = timezone.now()
    payment.reversed_by = user
    payment.reversal_remarks = remarks or ''
    payment.save(update_fields=['status', 'is_reversed', 'reversed_at', 'reversed_by', 'reversal_remarks'])

    for inv_id in affected_invoice_ids:
        invoice = Invoice.objects.get(id=inv_id)
        refresh_invoice_status(invoice)

    # --- accounting integration: reverse linked system income + voucher ---
    # Inside the atomic block: a failed income reversal rolls everything back.
    from apps.income.services import reverse_fee_payment_income
    reverse_fee_payment_income(payment, user=user, reason=remarks)

    return refunds_deleted


def amount_in_words(num):
    """NPR amount in words, always generated from the cash amount received."""
    try:
        num = float(num or 0)
    except (TypeError, ValueError):
        num = 0
    if num <= 0:
        return 'NPR Zero Rupees Only'
    ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven',
            'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen',
            'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
    tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty',
            'Seventy', 'Eighty', 'Ninety']

    def convert(n):
        if n < 20:
            return ones[n]
        if n < 100:
            return tens[n // 10] + (f' {ones[n % 10]}' if n % 10 else '')
        if n < 1000:
            return ones[n // 100] + ' Hundred' + (f' and {convert(n % 100)}' if n % 100 else '')
        if n < 100000:
            return convert(n // 1000) + ' Thousand' + (f' {convert(n % 1000)}' if n % 1000 else '')
        if n < 10000000:
            return convert(n // 100000) + ' Lakh' + (f' {convert(n % 100000)}' if n % 100000 else '')
        return convert(n // 10000000) + ' Crore' + (f' {convert(n % 10000000)}' if n % 10000000 else '')

    rupees = int(num)
    paise = int(round((num - rupees) * 100))
    words = f'NPR {convert(rupees)} Rupees'
    if paise > 0:
        words += f' and {convert(paise)} Paisa'
    return words + ' Only'


def build_payment_receipt(payment):
    """Authoritative receipt data for a payment — the single source of truth.

    Every rupee is traceable to this transaction's immutable snapshots
    (PaymentItem / PaymentCarryForwardSettlement rows). Sections:
      previous_dues  - old-session dues settled by this payment
      current_items  - current-session charges touched by this payment
      summary        - equations that ALWAYS balance:
          total_payable_bill = prev_due_before + current_net
          total_applied      = prev_paid + current_paid
          cash + advance_consumed == total_applied + new_advance
          remaining_due_bill = prev_due_after + current_due_after
      (NOT total_payable - total_applied: that would double-count amounts
      paid BEFORE this transaction as still due.)
    """
    from apps.fees.models import InvoiceItem

    cash = _q(_d(payment.amount))
    consumed = _q(_d(payment.advance_consumed))
    new_advance = _q(_d(payment.advance))

    previous_dues = []
    for s in payment.cf_settlements.select_related(
        'carry_forward_due', 'carry_forward_due__fee_head',
        'carry_forward_due__from_academic_year',
    ).order_by('id'):
        cf = s.carry_forward_due
        head = cf.fee_head_name or (cf.fee_head.name if cf.fee_head else '')
        if s.due_before is not None:
            due_before = _q(_d(s.due_before))
            due_after = _q(_d(s.due_after)) if s.due_after is not None else _q(due_before - _d(s.amount))
            settled_before = _q(_d(cf.due_amount) - due_before)
            estimated = False
        else:  # legacy row without snapshots: best-effort from live state
            due_after = _q(max(_d(cf.due_amount) - _d(cf.amount_settled), Decimal('0.00')))
            due_before = _q(due_after + _d(s.amount))
            settled_before = _q(_d(cf.due_amount) - due_before)
            estimated = True
        previous_dues.append({
            'fee_head': head,
            'month': cf.month or '',
            'from_session': cf.from_academic_year.name if cf.from_academic_year else '',
            'original_due': _q(_d(cf.due_amount)),
            'settled_before': settled_before,
            'due_before': due_before,
            'paid_now': _q(_d(s.amount)),
            'cash_paid': _q(_d(s.amount) - _d(s.advance_amount)),
            'advance_used': _q(_d(s.advance_amount)),
            'due_after': due_after,
            'estimated': estimated,
        })

    current_items = []
    touched_invoice_ids = set()
    fine_added_total = Decimal('0.00')
    # The invoice lines this payment touches, so the summary can total fine and
    # waived fine without re-querying them per item.
    touched_items = []
    for pi in payment.items.select_related('fee_head', 'invoice').order_by('id'):
        touched_invoice_ids.add(pi.invoice_id)
        fine_added_total += _d(pi.fine_added)
        # The invoice line this payment item settled. Needed for the benefit
        # identity and any waived fine, neither of which is snapshotted on the
        # payment row - and a receipt has to name them.
        # One-time lines are stored as '' on some rows and NULL on older rows.
        # Matching only by invoice+head picked an arbitrary month and put its
        # benefit/waiver on this receipt. Use the same empty-or-null rule as
        # reversal so the snapshot lands on the right line.
        month_filter = (Q(month=pi.month) if pi.month
                        else Q(month='') | Q(month__isnull=True))
        live_item = InvoiceItem.objects.filter(
            invoice_id=pi.invoice_id, fee_head_id=pi.fee_head_id,
        ).filter(month_filter).first()
        if live_item is not None:
            touched_items.append(live_item)
        if pi.gross_amount is not None:
            gross = _q(_d(pi.gross_amount))
            net = _q(_d(pi.net_payable)) if pi.net_payable is not None else _q(gross - _d(pi.discount) + _d(pi.fine))
            paid_before = _q(_d(pi.paid_before)) if pi.paid_before is not None else None
            due_after = _q(_d(pi.due_after)) if pi.due_after is not None else None
            estimated = False
        else:  # legacy row: derive from live invoice state
            if live_item:
                gross = _q(_d(live_item.amount))
                net = _q(_d(live_item.amount) - _d(live_item.discount)
                         + _d(live_item.fine) - _d(live_item.fine_waived))
                applied_now = _q(_d(pi.amount) + _d(pi.advance_amount) + _d(pi.fine))
                paid_before = _q(max(_d(live_item.amount_paid) - applied_now, Decimal('0.00')))
                due_after = _q(max(net - _d(live_item.amount_paid), Decimal('0.00')))
            else:
                gross = _q(_d(pi.amount) + _d(pi.discount))
                net = _q(gross - _d(pi.discount) + _d(pi.fine))
                paid_before = Decimal('0.00')
                due_after = Decimal('0.00')
            estimated = True
        # Benefit identity and waiver come from the payment's own snapshot where
        # present. Falling back to the live invoice line only serves rows
        # recorded before these columns existed; for those the line is the best
        # available source. Resolved first because the discount below needs the
        # waiver to satisfy the identity.
        if getattr(pi, 'fine_waived', None) is not None:
            fine_waived = _q(_d(pi.fine_waived))
        else:
            fine_waived = _q(_d(getattr(live_item, 'fine_waived', 0) or 0))
        benefit_type = (getattr(pi, 'benefit_type', None)
                        or getattr(live_item, 'benefit_type', None) or _BENEFIT_PLAIN)
        benefit_label = (getattr(pi, 'benefit_label', None)
                         or getattr(live_item, 'benefit_label', '') or '')

        # The line's totals when snapshotted.
        #
        # `pi.fine`/`pi.discount` are only what THIS payment applied, so they
        # cannot describe the whole charge - a line whose fine predates the
        # payment has pi.fine = 0 while the line still carries a fine.
        #
        # Rows from before these columns existed keep the previous behaviour of
        # deriving discount from the identity, so an old reprint still shows the
        # figures that receipt was originally printed with. Substituting today's
        # line figures instead would make it disagree with its own net.
        if getattr(pi, 'line_discount', None) is not None:
            line_discount = _q(_d(pi.line_discount))
            line_fine_total = _q(_d(pi.line_fine))
        else:
            line_fine_total = _q(_d(pi.fine))
            line_discount = _q(gross + line_fine_total - fine_waived - net)

        cash_paid = _q(_d(pi.amount) + _d(pi.fine))
        adv_used = _q(_d(pi.advance_amount))
        paid_now = _q(cash_paid + adv_used)
        current_items.append({
            'fee_head': pi.fee_head.name if pi.fee_head else '',
            'month': pi.month or '',
            'invoice_no': pi.invoice.invoice_no if pi.invoice else '',
            'gross': gross,
            'discount': line_discount,
            'discount_applied_this_payment': _q(_d(pi.discount)),
            'discount_type': getattr(pi, 'discount_type', None) or _DT_FIXED,
            'discount_value': str(_q(_d(getattr(pi, 'discount_value', 0) or 0))),
            'benefit_type': benefit_type,
            'benefit_label': benefit_label,
            'fine': line_fine_total,
            'fine_waived': fine_waived,
            # Full fine THIS payment added to the line (may exceed the
            # cash-covered portion in `fine_added`) so receipts can show it.
            'fine_added': _q(_d(pi.fine_added)),
            # What this payment actually settled as fine, as opposed to the
            # line's total above. Kept so cash reconciles against the ledger.
            'fine_covered_this_payment': _q(_d(pi.fine)),
            'net': net,
            'paid_before': paid_before,
            'paid_now': paid_now,
            'cash_paid': cash_paid,
            'advance_used': adv_used,
            'due_after': due_after,
            'estimated': estimated,
        })

    prev_before = _q(sum((_d(r['due_before']) for r in previous_dues), Decimal('0.00')))
    prev_paid = _q(sum((_d(r['paid_now']) for r in previous_dues), Decimal('0.00')))
    prev_after = _q(sum((_d(r['due_after']) for r in previous_dues), Decimal('0.00')))
    cur_net = _q(sum((_d(r['net']) for r in current_items), Decimal('0.00')))
    cur_paid = _q(sum((_d(r['paid_now']) for r in current_items), Decimal('0.00')))
    cur_after = _q(sum((_d(r['due_after']) for r in current_items), Decimal('0.00')))

    total_payable = _q(prev_before + cur_net)
    total_applied = _q(prev_paid + cur_paid)
    # True remainder on the touched charges AFTER this payment. Amounts paid
    # before this transaction are already inside due_after (i.e. excluded),
    # so paid-before money is never shown as due again.
    remaining_due = _q(max(prev_after + cur_after, Decimal('0.00')))
    balanced = _q(cash + consumed) == _q(total_applied + new_advance)

    # The reductions, broken out by WHY rather than summed into one discount.
    #
    # A parent reading "you paid Rs. 500 less" learns nothing. "Scholarship
    # Rs. 300, Sibling discount Rs. 200" tells them what their child received and
    # is the only way the school can answer "how much did we give away in merit
    # scholarships this year?" - so the receipt and the reports read the same
    # grouping. Only non-zero terms appear; an ordinary discount is one row.
    benefit_lines = []
    _acc = {}
    for r in current_items:
        d = _q(_d(r['discount']))
        if d <= 0:
            continue
        key = r.get('benefit_type') or 'plain'
        entry = _acc.get(key)
        if entry is None:
            entry = _acc[key] = {
                'benefit_type': key,
                'label': _benefit_display(key),
                'custom_labels': [],
                'total': Decimal('0.00'),
            }
        entry['total'] += d
        custom = (r.get('benefit_label') or '').strip()
        if custom and custom not in entry['custom_labels']:
            entry['custom_labels'].append(custom)

    for key in sorted(_acc, key=lambda k: (-_acc[k]['total'], k)):
        entry = _acc[key]
        entry['total'] = _q(entry['total'])
        benefit_lines.append(entry)

    # Totalled from the per-line figures just built, not from the live invoice
    # rows. `touched_items` re-reads today's state, so a later waiver or resync
    # would silently change what an old receipt adds up to - and would do it only
    # in the summary, leaving the itemised lines above it unchanged.
    fine_waived_total = _q(sum((_d(r['fine_waived']) for r in current_items), Decimal('0.00')))
    fine_total = _q(sum((_d(r['fine']) for r in current_items), Decimal('0.00')))

    student = payment.student
    if student is not None:
        klass = getattr(student, 'current_class', None)
        section = getattr(student, 'section', None)
        student_info = {
            'name': getattr(student, 'full_name', '') or '',
            'admission_no': getattr(student, 'admission_no', '') or '',
            'roll_no': getattr(student, 'roll_no', '') or '',
            'class_name': getattr(klass, 'name', '') or '' if klass else '',
            'section_name': getattr(section, 'name', '') or '' if section else '',
            'guardian': getattr(student, 'father_name', '') or '',
            'phone': getattr(student, 'phone', '') or getattr(student, 'father_phone', '') or '',
        }
    else:
        student_info = {}

    return {
        'payment_id': payment.id,
        'payment_no': payment.payment_no,
        'receipt_no': payment.receipt_no or payment.payment_no,
        'date': str(payment.date),
        'date_bs': payment.date_bs or '',
        'payment_time': payment.created_at.strftime('%I:%M %p') if payment.created_at else '',
        'payment_mode': payment.payment_mode,
        'payment_mode_display': payment.get_payment_mode_display(),
        'transaction_id': payment.transaction_id or '',
        'remarks': payment.remarks or '',
        'received_by': (
            getattr(payment.received_by, 'full_name', '') or
            getattr(payment.received_by, 'username', '')
        ) if payment.received_by_id else '',
        'academic_year': payment.academic_year.name if payment.academic_year else '',
        'status': payment.status,
        'is_reversed': payment.is_reversed,
        'student': student_info,
        'previous_dues': previous_dues,
        'current_items': current_items,
        'benefit_lines': benefit_lines,
        'summary': {
            'prev_due_before': str(prev_before),
            'prev_paid': str(prev_paid),
            'prev_due_after': str(prev_after),
            'current_net': str(cur_net),
            'current_paid': str(cur_paid),
            'current_due_after': str(cur_after),
            'total_payable': str(total_payable),
            'total_applied': str(total_applied),
            'cash_received': str(cash),
            'advance_consumed': str(consumed),
            'new_advance': str(new_advance),
            'remaining_due': str(remaining_due),
            'discount': str(_q(_d(payment.discount))),
            # Reductions split by benefit, for a receipt that names each one.
            'discount_by_benefit': benefit_lines,
            'fine_waived': str(fine_waived_total),
            'discount_pct': str(_q(_d(getattr(payment, 'discount_pct', 0) or 0))),
            'discount_fixed': str(_q(_d(getattr(payment, 'discount_fixed', 0) or 0))),
            # Full fine charged by this payment (may exceed the cash-covered
            # payment.fine when partially paid). Legacy rows predate
            # fine_added, so fall back to payment.fine for those.
            'fine': str(_q(max(_d(payment.fine), fine_added_total))),
            'balanced': balanced,
        },
        'amount_in_words': amount_in_words(cash),
    }
