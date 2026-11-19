"""Centralized money math — the ONLY place currency is calculated.

Every fee/discount/fine/net/due/advance figure in the system must flow
through these helpers so that:

- percentage discounts never create floating-point errors
  (e.g. Rs.1,599 x 7.5% -> exactly Rs.120, whole rupees, HALF_UP),
- fee accounting uses exact whole rupees (no paise),
- discount/fine/due equations are identical in the fee engine,
  the payment engine, receipts, ledgers and reports.

Conventions:
- All money RETURNS are Decimal (whole rupees unless stated).
- Percentage rates are validated: finite, 0..100 inclusive.
- Currency inputs are validated: finite, >= 0 (no NaN/Infinity/negatives).
"""
from decimal import Decimal, ROUND_HALF_UP, InvalidOperation

RUPEE = Decimal('1')
CENT = Decimal('0.01')

DISCOUNT_NONE = 'none'
DISCOUNT_FIXED = 'fixed'
DISCOUNT_PERCENTAGE = 'percentage'
DISCOUNT_MIXED = 'mixed'

DISCOUNT_TYPE_CHOICES = [
    (DISCOUNT_NONE, 'No Discount'),
    (DISCOUNT_FIXED, 'Fixed Amount'),
    (DISCOUNT_PERCENTAGE, 'Percentage'),
    (DISCOUNT_MIXED, 'Mixed (percentage + fixed in one payment)'),
]

# ---------------------------------------------------------------------------
# Benefit taxonomy.
#
# `discount_type` above answers HOW a reduction was computed. These answer WHY -
# and a receipt has to say why, because "you paid Rs. 500 less" and "your son is
# a boarder" are not the same sentence to a parent. Without this the only way to
# report a concession was one undifferentiated Discount line, which made the
# school unable to answer "how much did we give away in scholarships last year?"
#
# `plain` is the important one: most discounts are just discounts and must keep
# rendering as before. Everything else is opt-in, so no existing line changes.
# ---------------------------------------------------------------------------
BENEFIT_PLAIN = 'plain'
BENEFIT_SCHOLARSHIP = 'scholarship'
BENEFIT_SIBLING = 'sibling'
BENEFIT_MERIT = 'merit'
BENEFIT_STAFF_CHILD = 'staff_child'
BENEFIT_EARLY_PAYMENT = 'early_payment'
BENEFIT_ANNUAL_PAYMENT = 'annual_payment'
BENEFIT_TRANSPORT = 'transport'
BENEFIT_HOSTEL = 'hostel'
BENEFIT_CONCESSION = 'concession'
BENEFIT_WAIVER = 'waiver'
BENEFIT_FINE_WAIVER = 'fine_waiver'

BENEFIT_TYPE_CHOICES = [
    (BENEFIT_PLAIN, 'Discount'),
    (BENEFIT_SCHOLARSHIP, 'Scholarship'),
    (BENEFIT_SIBLING, 'Sibling Discount'),
    (BENEFIT_MERIT, 'Merit / Academic Scholarship'),
    (BENEFIT_STAFF_CHILD, 'Staff Child Concession'),
    (BENEFIT_EARLY_PAYMENT, 'Early Payment Discount'),
    (BENEFIT_ANNUAL_PAYMENT, 'Annual Payment Discount'),
    (BENEFIT_TRANSPORT, 'Transport Concession'),
    (BENEFIT_HOSTEL, 'Hostel Concession'),
    (BENEFIT_CONCESSION, 'Special Concession'),
    (BENEFIT_WAIVER, 'Fee Waiver'),
    (BENEFIT_FINE_WAIVER, 'Fine Waiver'),
]

# True when the benefit is a scholarship rather than an ordinary discount. Kept
# as a set so the places that ask "was this money given for merit?" do not each
# re-invent the list.
SCHOLARSHIP_BENEFITS = frozenset({
    BENEFIT_SCHOLARSHIP, BENEFIT_MERIT, BENEFIT_SIBLING, BENEFIT_STAFF_CHILD,
    BENEFIT_EARLY_PAYMENT, BENEFIT_ANNUAL_PAYMENT,
})


def is_scholarship_benefit(benefit_type):
    return (benefit_type or BENEFIT_PLAIN) in SCHOLARSHIP_BENEFITS


def _to_decimal(value, field='amount'):
    try:
        result = Decimal(str(value) if not isinstance(value, Decimal) else value)
    except (InvalidOperation, ValueError, TypeError, ArithmeticError):
        raise ValueError(f'{field} must be a valid number.')
    if not result.is_finite():
        raise ValueError(f'{field} must be finite (NaN/Infinity not allowed).')
    return result


def qr(value):
    """Round to exact whole rupees (HALF_UP). THE fee-accounting rounding."""
    return _to_decimal(value).quantize(RUPEE, rounding=ROUND_HALF_UP)


def q2(value):
    """Round to paisa (HALF_UP). Only for display/interop, never stored."""
    return _to_decimal(value).quantize(CENT, rounding=ROUND_HALF_UP)


def validate_money(value, field='amount', allow_zero=True):
    """Currency input guard: finite, non-negative (and non-zero if required)."""
    result = _to_decimal(value, field)
    if result < 0:
        raise ValueError(f'{field} cannot be negative.')
    if not allow_zero and result <= 0:
        raise ValueError(f'{field} must be positive.')
    return result


def validate_pct(rate, field='discount_pct'):
    """Percentage guard: finite number within 0..100 inclusive."""
    result = _to_decimal(rate, field)
    if result < 0:
        raise ValueError(f'{field} cannot be negative.')
    if result > 100:
        raise ValueError(f'{field} cannot exceed 100%.')
    return result


def pct_amount(gross, rate):
    """Discount amount for gross at rate%: whole rupees, HALF_UP.

    Example: pct_amount(1600, 10) == 160; pct_amount(1599, 7.5) == 120.
    """
    gross = validate_money(gross, 'gross')
    rate = validate_pct(rate)
    return (gross * rate / 100).quantize(RUPEE, rounding=ROUND_HALF_UP)


def discount_for(gross, discount_type, discount_value):
    """Authoritative per-line discount amount from (type, value).

    - percentage -> gross x value / 100 (validated 0..100)
    - fixed      -> value verbatim (validated >= 0)
    - none/mixed -> 0 here (mixed is composed by the caller per part)
    """
    gross = validate_money(gross, 'gross')
    dtype = (discount_type or DISCOUNT_NONE).strip().lower()
    if dtype == DISCOUNT_PERCENTAGE:
        return pct_amount(gross, discount_value)
    if dtype == DISCOUNT_FIXED:
        fixed = validate_money(discount_value, 'discount_value')
        return qr(fixed)
    if dtype in (DISCOUNT_NONE, DISCOUNT_MIXED, ''):
        return Decimal('0')
    raise ValueError(f'Unknown discount_type: {discount_type!r}.')


def line_net(gross, discount, fine, fine_waived=0):
    """Net payable per charge: gross - discount + fine - fine_waived (whole rupees).

    `fine_waived` came last on purpose. A waived fine is money the school decided
    NOT to collect, so it subtracts - it is not a discount (it never reduced the
    fee) and not a refund (nothing was paid). Putting it in its own term keeps
    every historical line unchanged: a line with no waiver computes exactly what
    it did before the field existed.
    """
    return qr(validate_money(gross, 'gross')
              - validate_money(discount, 'discount')
              + validate_money(fine, 'fine')
              - validate_money(fine_waived, 'fine_waived'))


def line_due(gross, discount, fine, paid, fine_waived=0):
    """Remaining due per charge: max(0, net - paid). Never negative."""
    net = line_net(gross, discount, fine, fine_waived)
    return qr(max(net - _to_decimal(paid, 'paid'), Decimal('0')))


def discount_label(discount_type, discount_value, discount_amount):
    """Display basis for receipts: '10% (Rs.160)' for percentage,
    'Rs.160' for fixed/legacy, '' when zero."""
    try:
        amount = qr(discount_amount)
    except ValueError:
        amount = Decimal('0')
    if amount <= 0:
        return ''
    if (discount_type or '').strip().lower() == DISCOUNT_PERCENTAGE:
        try:
            rate = _to_decimal(discount_value, 'discount_value')
            rate_str = ('%g' % rate)
        except ValueError:
            rate_str = '?'
        return f'{rate_str}% (Rs.{amount:,.0f})'
    return f'Rs.{amount:,.0f}'
