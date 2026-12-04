"""The one place a payslip's deductions are worked out.

Every source a school can deduct from is collected here - the statutory
percentages on the salary structure, per-person recurring assignments, absence
and late rules, loan installments, advance recovery and manual entries - and
added into an ordered list of lines. The payslip then stores that list verbatim
so the printed slip, the register and a re-run six months later all read the
same numbers.

Two rules this file exists to enforce:

* **Every deduction is one line with a name.** An absence, a loan installment
  and a fine all leave the account by the same route, but they are different
  things to the school, and reporting them together is how a payroll becomes
  unauditable. `category` on each line keeps them separable.
* **Nothing silently vanishes.** A rule that cannot be worked out for a month
  reports why in `warnings` instead of quietly contributing zero, because a
  missing deduction is indistinguishable from a correctly-skipped one once it
  is on a payslip.

The statutory lines are the only ones that may come straight off the salary
structure's percentage columns. Everything else has to be assigned, scheduled
or entered -  which is the difference between a deduction the school decided on
and one the system inferred.
"""
from decimal import Decimal, ROUND_HALF_UP

CENT = Decimal('0.01')

# The four statutory percentages, in the order a payslip should show them.
# `account_code` matches the seeded chart of accounts (21600 PF/SSF Payable,
# 21500 Tax Payable) so Phase 5 can post each line to the right ledger.
STATUTORY_RULES = [
    ('PF', 'Provident Fund', 'pf_deduct_percent', '21600'),
    ('SSF', 'Social Security Fund', 'ssf_deduct_percent', '21600'),
    ('CIT', 'Citizen Investment Trust', 'cit_deduct_percent', '21600'),
    ('TAX', 'Income Tax (TDS)', 'tax_deduct_percent', '21500'),
]

# Keeps the printed slip in a predictable order: what the law takes first, then
# what the employee agreed to, then what the month itself caused.
SOURCE_ORDER = ['statutory', 'recurring', 'automatic', 'loan', 'advance', 'manual']


def q(value):
    """Money to two places, half-up -  the rounding every payslip figure uses."""
    return Decimal(value or 0).quantize(CENT, rounding=ROUND_HALF_UP)


def _base_amount(base, basic, total_allowances, gross):
    """What a percentage is applied to.

    `taxable` is deliberately the same as basic here. Taxable pay is not simply
    basic, and guessing it would silently change every TDS figure; until the
    school defines its own taxable components, treating it as basic is the
    conservative choice and is documented on the Deduction catalogue.
    """
    return {
        'basic': q(basic),
        'basic_allowances': q(basic) + q(total_allowances),
        'gross': q(gross),
        'taxable': q(basic),
        'fixed': None,
    }.get(base, q(basic))


def _line(label, amount, source, code='', category='', account_code='',
          deduction=None, reference='', reason=''):
    return {
        'label': label,
        'amount': q(amount),
        'source': source,
        'code': code,
        'category': category,
        'account_code': account_code,
        'deduction': deduction,
        'reference': reference,
        'reason': reason,
    }


# --------------------------------------------------------------------------
# Sources
# --------------------------------------------------------------------------

def statutory_lines(structure, basic, total_allowances, gross, ctx=None,
                     skip_codes=None):
    """PF / SSF / CIT / TDS, straight off the salary structure.

    Fallback only: a statutory head that has its own StaffDeduction assignment
    is charged by `assignment_lines`, so charging it here too would deduct PF
    (or SSF/CIT/Tax) twice. `compute` passes the assigned codes in `skip_codes`.
    """
    if not structure:
        return []
    skip_codes = skip_codes or set()
    out = []
    for code, label, attr, account_code in STATUTORY_RULES:
        if code in skip_codes:
            continue
        # The catalogue row is the switch the Deductions screen exposes. If an
        # administrator deactivates PF there, the structure's fallback must not
        # keep charging it behind their back.
        row = _catalogue_row(code, ctx)
        if row is not None and not row.is_active:
            continue
        percent = Decimal(getattr(structure, attr, 0) or 0)
        if percent <= 0:
            continue
        out.append(_line(
            label, q(basic) * percent / 100, 'statutory',
            code=code, category='statutory', account_code=account_code,
            deduction=row.id if row is not None else None,
        ))
    return out


def assignment_lines(employee, basic, total_allowances, gross,
                     academic_year=None, on_date=None, ctx=None):
    """Recurring deductions this person has been given.

    An assignment without a percentage is a flat amount; one with a percentage
    is worked out against whichever base it carries, falling back to the
    catalogue's base when the assignment leaves it blank.
    """
    from django.db.models import Q

    from .models import StaffDeduction

    if ctx is not None:
        # A pre-loaded list, already filtered to this person and sorted the way
        # the query below sorts it. Both narrowings are the same tests, done on
        # the rows in hand.
        if academic_year is None:
            qs = [a for a in ctx.assignments.get(employee.id, ())
                  if a.academic_year_id is None]
        else:
            want = getattr(academic_year, 'id', academic_year)
            qs = [a for a in ctx.assignments.get(employee.id, ())
                  if a.academic_year_id in (None, want)]
        if on_date is not None:
            qs = [a for a in qs
                  if a.effective_from is None or a.effective_from <= on_date]
    else:
        qs = (StaffDeduction.objects
              .filter(employee=employee, is_active=True)
              .select_related('deduction'))
        if academic_year is not None:
            # A session-specific assignment and a standing one can both apply; a
            # duplicate deduction for the same catalogue row means the session one
            # overrides, so they are de-duplicated by deduction id below.
            qs = qs.filter(Q(academic_year=academic_year) | Q(academic_year__isnull=True))
        else:
            qs = qs.filter(academic_year__isnull=True)
        if on_date is not None:
            qs = qs.filter(Q(effective_from__isnull=True) | Q(effective_from__lte=on_date))
        qs = qs.order_by('academic_year', 'id')

    out, seen = [], set()
    for assignment in qs:
        deduction = assignment.deduction
        if not deduction.is_active:
            continue
        # The session-specific row was ordered first, so once a catalogue
        # entry has been used, a later standing row for the same entry is
        # superseded rather than added on top.
        if deduction.id in seen:
            continue
        base = assignment.calculation_base or deduction.calculation_base
        if assignment.is_percentage:
            base_amount = _base_amount(base, basic, total_allowances, gross)
            if base_amount is None:
                continue
            rate = Decimal(assignment.rate or deduction.default_rate or 0)
            amount = q(base_amount) * rate / 100
        else:
            amount = Decimal(assignment.amount or deduction.default_amount or 0)
        if amount <= 0:
            continue
        seen.add(deduction.id)
        out.append(_line(
            deduction.name, amount, 'recurring',
            code=deduction.code, category=deduction.category,
            account_code=deduction.account_code,
            deduction=deduction.id,
            reason=assignment.reason,
        ))
    return out


def automatic_lines(employee, year, month, basic, total_allowances, gross, ctx=None):
    """Absence, late marks and unpaid leave for one BS month.

    Every figure here is derived from the attendance register, so a month with
    nothing marked produces nothing — an absent register must not become an
    absent teacher. The day rate comes from the school's own policy rather than
    a hard-coded 30 or 26, because the choice changes the amount by a third.
    """
    from .attendance_rules import (
        absence_units, attendance_summary, late_charge_units, late_money,
    )
    from .models import Deduction, HRSetting

    settings_row = ctx.settings_row if ctx is not None else HRSetting.load()
    if ctx is not None:
        summary = attendance_summary(
            employee, year, month, settings_row,
            rows=ctx.attendance.get((employee.id, month), []),
            leave_days=ctx.leave_days.get((employee.id, month), 0))
    else:
        summary = attendance_summary(employee, year, month, settings_row)
    if not summary['has_data']:
        return [], []

    warnings = []
    out = []
    if ctx is not None:
        by_code = {code: ctx.catalogue.get(code) for code in
                   ('ABSENT', 'UNPAID_LEAVE', 'LATE')}
    else:
        by_code = {d.code: d for d in Deduction.objects.filter(
            code__in=('ABSENT', 'UNPAID_LEAVE', 'LATE'))}

    gross_rate = q(gross) / Decimal(summary['daily_divisor'])

    # Absence and unpaid leave both cost a day's pay, but they are kept apart:
    # one is a policy outcome, the other is time the school granted and chose
    # not to pay for. Reporting them as one number hides which it was.
    absent_days = Decimal(summary['absent_days'])
    unpaid_days = Decimal(summary['unpaid_leave_days'])
    half_days = Decimal(summary['half_day_count']) * Decimal('0.5')

    # One reason per line describing only what that line covers. A shared
    # sentence listing every category made a half-day charge read as "2 unpaid
    # leave days" too, which is exactly the confusion a payslip must not cause.
    def reason_for(days, noun):
        return (f'{_trim(days)} {_trim_word(days)} of {noun} at Rs. '
                f'{_trim(gross_rate)} per day, over '
                f'{summary["daily_divisor"]} working days')

    def add(code, days, label_suffix, noun):
        deduction = by_code.get(code)
        if not deduction or days <= 0:
            return
        amount = q(gross_rate * days)
        if amount <= 0:
            return
        label = deduction.name if label_suffix is None else f'{deduction.name} ({label_suffix})'
        out.append(_line(
            label, amount, 'automatic',
            code=deduction.code, category=deduction.category,
            account_code=deduction.account_code, deduction=deduction.id,
            reason=reason_for(days, noun),
        ))

    add('ABSENT', absent_days, None if absent_days == 1 else 'absent', 'absence')
    add('UNPAID_LEAVE', unpaid_days, None if unpaid_days == 1 else 'unpaid leave', 'unpaid leave')
    if half_days > 0:
        add('ABSENT', half_days, 'half day', 'half day')

    # Late marks: either money per band, or whole absent days. Never both.
    # Late marks: either money per band, or whole absent days. Never both.
    late_days, marks = late_charge_units(summary, settings_row)
    if late_days > 0:
        add('ABSENT', late_days,
            'late marks counted as absent',
            f'absence ({marks} late mark(s), {settings_row.late_marks_per_absent} to one day)')
    elif marks > 0:
        amount = late_money(summary, settings_row)
        deduction = by_code.get('LATE')
        if deduction and amount > 0:
            out.append(_line(
                deduction.name, amount, 'automatic',
                code=deduction.code, category=deduction.category,
                account_code=deduction.account_code, deduction=deduction.id,
                reason=f'{marks} late mark(s), {_trim(summary["late_minutes"])} '
                       f'minutes past the start time',
            ))

    return out, warnings


def _trim(value):
    """Drop a pointless `.0` so a reason reads '2', not '2.0'."""
    d = Decimal(str(value))
    return str(d.normalize())


def _trim_word(value):
    d = Decimal(str(value))
    return 'day' if d == 1 else 'days'


def total_late_minutes(summary):
    return summary.get('late_minutes', 0)


def sync_recovery_progress(lines, warnings=None):
    """Bring loans and advances up to date after lines are written.

    Only the sources that carry a `reference` matter here. A loan that has just
    had its final installment written should read Closed and `4 of 4` today,
    not on some later run when the engine happens to look at it again - the
    person reading the ledger today is the one who needs it right.

    Held (unapproved) lines deliberately do not move the counters: the money
    has not left yet, so the balance must still show as owed.
    """
    from .models import SalaryAdvance, StaffLoan

    loan_refs, advance_refs = set(), set()
    for ln in lines:
        ref = ln.get('reference') or ''
        if not ref:
            continue
        if ln['source'] == 'loan':
            loan_refs.add(ref)
        elif ln['source'] == 'advance':
            advance_refs.add(ref)

    for ref in sorted(loan_refs, key=lambda x: int(x) if x.isdigit() else 0):
        loan = StaffLoan.objects.filter(pk=ref).first()
        if loan is None:
            continue
        done = loan.installments_settled
        fields = []
        if done != loan.installments_done:
            loan.installments_done = done
            fields.append('installments_done')
        if loan.status == 'Active' and loan.balance <= 0:
            loan.status = 'Closed'
            fields.append('status')
            if warnings is not None:
                warnings.append(
                    f'Loan #{loan.id} is fully recovered and has been closed.')
        if fields:
            loan.save(update_fields=fields + ['updated_at'])

    for ref in sorted(advance_refs, key=lambda x: int(x) if x.isdigit() else 0):
        adv = SalaryAdvance.objects.filter(pk=ref).first()
        if adv is None:
            continue
        # An advance with no plan settles against its month when that month is
        # paid, which `bulk_pay` handles. A planned one clears itself as the
        # slices add up.
        if adv.monthly_recovery and adv.status == 'Pending' and adv.balance <= 0:
            adv.status = 'Settled'
            adv.settled_date = None
            adv.save(update_fields=['status', 'settled_date'])


def loan_lines(employee, year, month, basic, total_allowances, gross, ctx=None):
    """This month's installment on any active loan.

    Only the months a loan is actually scheduled for are charged, and the last
    installment is trimmed to whatever is still owed. Recovering a fixed amount
    every month regardless of balance is how a school ends up taking more than
    it lent; recovering nothing after the schedule ends is how a balance sits on
    the books forever.
    """
    from .models import Deduction, StaffLoan

    warnings = []
    out = []
    if ctx is not None:
        deduction = ctx.catalogue.get('LOAN')
        loans = list(ctx.loans.get(employee.id, ()))
    else:
        deduction = Deduction.objects.filter(code='LOAN').first()
        loans = list(StaffLoan.objects.filter(employee=employee, status='Active'))
    if not deduction:
        return out, warnings

    for loan in loans:
        balance = q(loan.balance)
        if balance <= 0:
            # Fully recovered but still marked active: close it out rather than
            # leaving a live loan with nothing to recover.
            #
            # Skipped on a read-only pre-load. A screen that merely quotes what
            # is owed must not write to the books as a side effect, and closing
            # it changes no number here anyway — a zero balance contributes
            # nothing either way.
            if ctx is not None and ctx.read_only:
                continue
            loan.status = 'Closed'
            loan.save(update_fields=['status', 'updated_at'])
            warnings.append(
                f'Loan #{loan.id} is fully recovered and has been closed.')
            continue
        if not _is_scheduled_month(loan, year, month):
            continue

        installment = q(loan.monthly_installment)
        amount = installment if installment < balance else balance
        if amount <= 0:
            continue
        out.append(_line(
            deduction.name, amount, 'loan',
            code=deduction.code, category=deduction.category,
            account_code=deduction.account_code, deduction=deduction.id,
            reference=str(loan.id),
            reason=f'Installment {loan.installments_done + 1} of '
                   f'{loan.total_installments} on Rs. {q(loan.principal)} '
                   f'(balance Rs. {balance})',
        ))
    return out, warnings


def _advance_plan_start(adv):
    """Which BS month a recovery plan begins in.

    A planned advance starts recovering from the month the money was actually
    handed over, not from the month it was taken for. Those differ: taking
    advance in Kartik against Mangsir means the salary has not run yet, so
    waiting until Mangsir to start recovering would leave the teacher
    out-of-pocket for a month the school already owes them.

    `paid_date` is when the money left; falling back to the adjustment month
    keeps an advance with no date recorded from silently never recovering.
    """
    if adv.paid_date:
        from .bsdate import ad_to_bs_period

        y, m = ad_to_bs_period(adv.paid_date)
        return (y, m)
    return (adv.adjustment_year, adv.adjustment_month)


def _advance_plan_allows(adv, year, month):
    """Does a planned advance get recovered in this month?

    A plan with a stated month count recovers for exactly that many months from
    its start. Without a count the plan is open-ended and recovers every month
    until the balance clears — which is what "recover 5,000 a month until it's
    paid" means, and is the more common arrangement.
    """
    if Decimal(adv.monthly_recovery or 0) <= 0:
        return False
    start = _index(*_advance_plan_start(adv))
    this = _index(year, month)
    if this < start:
        return False
    if int(adv.recovery_months or 0) > 0:
        return (this - start) < int(adv.recovery_months)
    return True


def _index(year, month):
    return (year * 12) + month


def _is_scheduled_month(loan, year, month):
    """Is this the BS month a loan is due in?

    Walked from the start month rather than checked against a stored end month,
    because the end of a loan is implied by its installment count — and a
    schedule that overruns must stop recovering once the balance clears.
    """
    start_index = (loan.start_year * 12) + loan.start_month
    this_index = (year * 12) + month
    if this_index < start_index:
        return False
    span = int(loan.total_installments or 0)
    if span <= 0:
        return True
    return (this_index - start_index) < span


def advance_lines(employee, year, month, basic, total_allowances, gross, ctx=None):
    """Recovery on a salary advance taken earlier.

    An advance with no recovery plan keeps its original behaviour — it settles in
    full when the month it was taken for is finally paid, and is not also
    recovered month by month. With a plan, each payroll takes the agreed slice
    until the balance clears, and the month the advance was actually for takes
    whatever remains so the two legs never double-count the same money.
    """
    from .models import Deduction, SalaryAdvance

    warnings = []
    out = []
    if ctx is not None:
        deduction = ctx.catalogue.get('ADVANCE')
        advances = ctx.advances.get(employee.id, ())
    else:
        deduction = Deduction.objects.filter(code='ADVANCE').first()
        advances = SalaryAdvance.objects.filter(employee=employee, status='Pending')
    if not deduction:
        return out, warnings

    for adv in advances:
        balance = q(adv.balance)
        if balance <= 0:
            continue

        planned = _advance_plan_allows(adv, year, month)
        is_its_month = (year == adv.adjustment_year and month == adv.adjustment_month)
        has_plan = Decimal(adv.monthly_recovery or 0) > 0

        if has_plan:
            # With a plan the money is recovered in slices, but only across the
            # months the plan covers. Before the plan starts, or once it has
            # ended, nothing comes off: the month the advance was taken for is
            # not automatically charged, because by then it is usually already
            # recovered and charging what remained would take it twice.
            if not planned:
                continue
            amount = q(adv.monthly_recovery)
            if amount > balance:
                amount = balance
            label = deduction.name
        else:
            # No plan: the advance stands until the salary month it was taken
            # for is paid, then settles in one go. That is the original
            # behaviour and it only ever fires on its own month.
            if not is_its_month:
                continue
            amount = balance
            from .bsdate import month_name

            label = (f'{deduction.name} '
                     f'(settles {month_name(adv.adjustment_month)} '
                     f'{adv.adjustment_year})')

        if amount <= 0:
            continue
        out.append(_line(
            label, amount, 'advance',
            code=deduction.code, category=deduction.category,
            account_code=deduction.account_code, deduction=deduction.id,
            reference=str(adv.id),
            reason=f'Recovery on Rs. {q(adv.amount)} advance '
                   f'(balance Rs. {balance})',
        ))
    return out, warnings


def manual_lines(employee, year, month, basic=None, total_allowances=None,
                 gross=None, ctx=None):
    """Deductions an accountant entered by hand for this month.

    Read from the database rather than recomputed, so a typed-in fine survives
    a re-run of payroll for the same month. Only settled lines are charged: a
    fine still waiting for approval is not money off this month's salary, and
    including it here would put a figure on the payslip that the approver may
    yet take back.
    """
    from .models import PayrollDeduction

    out = []
    if ctx is not None:
        rows = ctx.manual.get((employee.id, year, month), ())
    else:
        rows = PayrollDeduction.settled().filter(
            employee=employee, year=year, month=month, source='manual'
        ).select_related('deduction')
    for row in rows:
        out.append(_line(
            row.label, row.amount, 'manual',
            code=row.deduction.code if row.deduction_id else '',
            category=row.deduction.category if row.deduction_id else 'manual',
            account_code=row.deduction.account_code if row.deduction_id else '',
            deduction=row.deduction_id,
            reference=row.reference,
            reason=row.reason,
        ))
    return out





# --------------------------------------------------------------------------
# Composition
# --------------------------------------------------------------------------

def _catalogue_row(code, ctx=None):
    """One catalogue row by code, from the prefetch when a ctx is available."""
    if ctx is not None:
        return ctx.catalogue.get(code)
    from .models import Deduction

    return Deduction.objects.filter(code=code).first()


def compute(employee, structure, year, month, academic_year=None,
            basic=None, total_allowances=None, gross=None, ctx=None):
    """Work out every deduction for one staff member in one BS month.

    Returns `(lines, total, warnings)`. `warnings` is a list of human strings for
    anything that could not be worked out; callers surface it rather than
    letting a silent zero through.

    `ctx` is an optional `Prefetch`. Without one this reads what it needs for
    this one person-month, which is the right shape for generating a single
    payslip. With one, it reads from a year already loaded — which is what a
    screen quoting a whole year for a whole staff needs.
    """
    if basic is None:
        basic = getattr(structure, 'basic_salary', 0) or 0
    basic = q(basic)
    if total_allowances is None:
        total_allowances = 0
    if gross is None:
        gross = getattr(structure, 'gross_salary', 0) or 0
    gross = q(gross)

    warnings = []
    lines = []

    # Recurring lines are worked out first: an assignment that actually charges
    # a statutory head (PF/SSF/CIT/Tax) replaces the structure's fallback on
    # that head. An inactive or zero assignment produces no line, so the
    # fallback still applies - skipping by assignment existence alone would
    # silently under-deduct.
    try:
        recurring = assignment_lines(
            employee, basic, total_allowances, gross,
            academic_year=academic_year, ctx=ctx)
    except Exception as exc:  # a broken rule must not void the payslip
        warnings.append(f'recurring deduction could not be worked out: {exc}')
        recurring = []
    assigned_codes = {ln.get('code') for ln in recurring}
    lines.extend(statutory_lines(
        structure, basic, total_allowances, gross, ctx,
        skip_codes=assigned_codes,
    ))
    lines.extend(recurring)

    for source, fn in (
        ('automatic', automatic_lines),
        ('loan', loan_lines),
        ('advance', advance_lines),
        ('manual', manual_lines),
    ):
        try:
            got = fn(employee, year, month, basic, total_allowances, gross,
                     ctx=ctx)
        except Exception as exc:  # a broken rule must not void the payslip
            warnings.append(f'{source} deduction could not be worked out: {exc}')
            continue
        if isinstance(got, tuple):
            got, extra = got
            warnings.extend(extra)
        lines.extend(got)

    lines = [ln for ln in lines if Decimal(ln['amount']) > 0]
    lines.sort(key=lambda ln: (SOURCE_ORDER.index(ln['source'])
                               if ln['source'] in SOURCE_ORDER else 99,
                               ln['label']))

    total = q(sum((Decimal(ln['amount']) for ln in lines), Decimal('0')))
    return lines, total, warnings


class Prefetch:
    """Everything `compute()` reads, loaded once for a whole year of work.

    `compute()` is written to stand alone: it loads whatever it needs for the
    one person-month it was asked about. That is the right shape for generating
    a single payslip, and the wrong shape for a screen that has to quote a year
    for the entire staff. Read that way, the same handful of reference rows —
    the deduction catalogue, the HR settings — get re-read once per
    person-month, and the assignments, loans and advances, none of which vary by
    month, get re-read twelve times each. A school of thirty staff over one BS
    year turned into four thousand queries and eleven seconds.

    Handing one of these to `compute()` replaces those reads with lookups into
    dicts already filled. The totals come out identical, because nothing here
    decides anything — it only stops the same row being fetched again.

    `read_only` says the caller is quoting rather than writing. On such a path
    `loan_lines` leaves a fully-recovered loan marked active instead of closing
    it: a screen has no business writing to the books, and a zero balance
    contributes nothing to the figure either way.
    """

    def __init__(self, employees, year, months, academic_year=None,
                 read_only=False):
        from .models import (
            Deduction, HRSetting, PayrollDeduction, SalaryAdvance,
            StaffDeduction, StaffLoan,
        )

        self.year = year
        self.months = list(months)
        self.academic_year = academic_year
        self.read_only = read_only
        self.emp_ids = [e.id for e in employees]

        # One row, read once, however many people and months follow.
        self.settings_row = HRSetting.load()

        # The catalogue is looked up by code, and the codes are a fixed handful.
        self.catalogue = {d.code: d for d in Deduction.objects.all()}

        # Grouped by person and pre-sorted, because these three do not vary by
        # month: the same answer applies to all twelve.
        self.assignments = self._by(
            StaffDeduction.objects.filter(
                employee_id__in=self.emp_ids, is_active=True
            ).select_related('deduction'),
            'employee_id')
        self.loans = self._by(
            StaffLoan.objects.filter(
                employee_id__in=self.emp_ids, status='Active'),
            'employee_id')
        self.advances = self._by(
            SalaryAdvance.objects.filter(
                employee_id__in=self.emp_ids, status='Pending'),
            'employee_id')

        # Session-specific assignments come first, then the standing ones, then
        # by id. That is what `ORDER BY academic_year, id` does on Postgres with
        # NULLs last on an ascending sort, and the session row is the one meant
        # to win a duplicate.
        for rows in self.assignments.values():
            rows.sort(key=lambda a: (a.academic_year_id is None,
                                     a.academic_year_id or 0, a.id))

        self.manual = self._by(
            PayrollDeduction.settled().filter(
                employee_id__in=self.emp_ids, year=year,
                month__in=self.months, source='manual'
            ).select_related('deduction'),
            'employee_id', 'year', 'month')

        self._load_attendance()

    @staticmethod
    def _by(qs, *keys):
        out = {}
        for row in qs:
            out.setdefault(tuple(getattr(row, k) for k in keys), []).append(row)
        return out

    def _load_attendance(self):
        """Bucket the whole year's register and approved unpaid leave by month.

        One query for the year rather than two per person-month, which for thirty
        staff is sixty-four queries instead of seven hundred and twenty. The
        bucketing walks the month windows the same way the per-month query would
        have bounded them, so a day lands in the month it belongs to.
        """
        from apps.attendance.models import Attendance, LeaveRequest
        from .attendance_rules import bs_month_range

        self.windows = {m: bs_month_range(self.year, m) for m in self.months}
        if not self.windows:
            self.attendance, self.leave_days = {}, {}
            return
        first = min(s for s, _ in self.windows.values())
        last = max(e for _, e in self.windows.values())

        self.attendance = {}
        for row in Attendance.objects.filter(
                teacher_id__in=self.emp_ids, date__gte=first, date__lte=last):
            for m, (start, end) in self.windows.items():
                if start <= row.date <= end:
                    self.attendance.setdefault((row.teacher_id, m), []).append(row)
                    break

        self.leave_days = {}
        for lr in LeaveRequest.objects.filter(
                employee_id__in=self.emp_ids, status='Approved', is_paid=False,
                start_date__lte=last, end_date__gte=first):
            for m, (start, end) in self.windows.items():
                lo, hi = max(lr.start_date, start), min(lr.end_date, end)
                if hi >= lo:
                    key = (lr.employee_id, m)
                    self.leave_days[key] = self.leave_days.get(key, 0) \
                        + (hi - lo).days + 1


# Sources that need sign-off before they can reduce someone's pay.
#
# A statutory percentage and a loan installment were agreed in advance; a manual
# fine typed in this morning was not. Splitting them this way means a school can
# let an accountant correct a typo without waiting for a principal, while an
# unexplained deduction still gets a second pair of eyes.
NEEDS_APPROVAL_SOURCES = ('manual',)


def approval_status(source, require_approval):
    """What status a freshly computed line should carry."""
    if require_approval and source in NEEDS_APPROVAL_SOURCES:
        return 'Pending'
    return 'Approved'


def manual_needs_approval(settings_row):
    """Does this school require sign-off on hand-entered deductions?"""
    return bool(getattr(settings_row, 'require_deduction_approval', False))


def loan_needs_approval(settings_row):
    """Does this school require sign-off before recovering a loan installment?"""
    return bool(getattr(settings_row, 'require_loan_approval', False))


def needs_signoff(source, settings_row):
    """Whether this source is held for approval at this school.

    Read off the settings object with a default, so a settings row created
    before these fields existed does not raise.
    """
    if source == 'manual':
        return manual_needs_approval(settings_row)
    if source == 'loan':
        return loan_needs_approval(settings_row)
    return False


def as_dict_by_label(lines):
    """The payslip's `deductions` JSONField content.

    Amounts, keyed by heading. This is what the old code got wrong - it wrote
    the percentages here, which is why the stored dict could not be printed.
    """
    return {ln['label']: str(ln['amount']) for ln in lines}


def split_by_signoff(lines, settings_row):
    """Separate computed lines into what is charged now and what waits.

    Returns `(charged, held, warnings)`. A line this school wants approved
    before it touches someone's pay is held: it is still written down, so the
    approver can see it, but it is *not* added to this month's total.

    Keeping it out of the total is the whole point. If a pending loan
    installment counted, the payslip would show less take-home than the
    employee actually receives, and the difference would vanish from the books
    the moment anyone approved or rejected it.
    """
    charged, held = [], []
    for ln in lines:
        (held if needs_signoff(ln['source'], settings_row) else charged).append(ln)

    warnings = []
    if held:
        named = ', '.join(f'{ln["label"]} Rs. {q(ln["amount"])}' for ln in held[:4])
        more = f' and {len(held) - 4} more' if len(held) > 4 else ''
        warnings.append(
            f'{len(held)} deduction{"" if len(held) == 1 else "s"} waiting for '
            f'approval, not deducted yet: {named}{more}.')
    return charged, held, warnings


def total_of(lines):
    """Sum line amounts, rounded to whole rupees."""
    return q(sum((Decimal(ln['amount']) for ln in lines), Decimal('0')))


def check_net(gross, total_deductions):
    """Guard against paying someone less than nothing.

    Returns `(net, blocked_reason)`. A negative net is not a number, it is a
    sign the deduction side is wrong - a loan installment bigger than the
    salary, or a percentage applied twice. Stopping it here is cheaper than
    explaining it later.
    """
    net = q(Decimal(gross or 0) - Decimal(total_deductions or 0))
    if net >= 0:
        return net, ''
    return net, (
        f'Total deductions {q(total_deductions)} exceed gross salary {q(gross)} '
        f'by {q(-net)} - net would be negative.'
    )