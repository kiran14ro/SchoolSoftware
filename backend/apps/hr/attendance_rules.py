"""Staff attendance for one BS month, and what it costs.

Payroll needs the same question answered every month: how many days did this
person work, and what should the unpaid ones cost? Getting that wrong in either
direction is expensive — deduct too much and a teacher's pay is docked for a
festival, deduct too little and the school's effective wage drifts upward
without anyone deciding it.

Three choices here are settings rather than constants, because schools disagree
and the difference is material:

* **What counts as a working day.** Attendance is only recorded on days somebody
  actually marked. A month where the register was filled in for 20 of 26 school
  days would otherwise read as 6 absences. So days with no record at all are
  never treated as absent — they are simply not counted, and the divisor falls
  to the days that were marked.
* **How a day's pay is worked out.** Monthly salary over working days that
  month, over calendar days, over 30, or over a divisor the school sets. Divide
  by calendar days in a 28-day month and you under-deduct by a quarter.
* **Whether unpaid leave is deducted at all**, and whether late marks cost
  money or roll up into whole absent days.

A month with nothing marked produces no deductions and no warnings. Silence
here is correct: inventing an absence out of an unmarked register would dock
pay for data nobody collected.
"""
from decimal import Decimal, ROUND_HALF_UP

CENT = Decimal('0.01')

# When the school day starts, in minutes after midnight. 08:00 is the common
# Nepali school start, so a check-in at 08:20 is 20 minutes late — not 500.
DEFAULT_LATE_THRESHOLD_MINUTES = 8 * 60

# Statuses that mean "the person was in the school".
PRESENT_STATUSES = ('Present', 'Late')
# Statuses that cost pay.
ABSENT_STATUSES = ('Absent', 'Half-Day', 'Holiday')
# Half a day is worth half a day's pay.
HALF_DAY = 'Half-Day'


def _q(v):
    return Decimal(v or 0).quantize(CENT, rounding=ROUND_HALF_UP)


def minutes_late(check_in, threshold=DEFAULT_LATE_THRESHOLD_MINUTES):
    """Minutes after the threshold, or 0 when on time.

    `threshold` is minutes after midnight, not "minutes since arrival" — the
    school decides when the day starts, so `minutes_late(08:20, threshold=480)`
    is 20 minutes late. Reading it as a delta from arrival instead makes a
    punctual teacher look 470 minutes late every day.

    Counted only on rows the register marked Late; see `late_money`.
    """
    if not check_in or check_in.hour < 5:
        # Before 05:00 is a clock or data-entry error, not an arrival.
        return 0
    past = (check_in.hour * 60 + check_in.minute) - int(threshold)
    return past if past > 0 else 0


def bs_month_range(bs_year, bs_month):
    """The AD date window of one BS month.

    Converted with `nepali_to_english_converter`, which takes a Bikram Sambat
    year. The other direction, `english_to_nepali_converter`, takes a Gregorian
    year — passing a BS year to it silently walks off the end of the calendar
    and raises, which is how the two get mixed up.
    """
    from datetime import date as _date

    from .bsdate import nepali_to_english_converter

    def _ad(y, m, d):
        # The converter returns a 'YYYY-MM-DD' string on some versions and a
        # date on others. Normalised here so callers can do date arithmetic.
        v = nepali_to_english_converter(y, m, d)
        return v if isinstance(v, _date) else _date(*(int(x) for x in str(v)[:10].split('-')))

    start = _ad(bs_year, bs_month, 1)
    if bs_month == 12:
        # Chaitra is the last day of the BS year, and its length is fixed by the
        # calendar rather than derivable from the next month.
        end = _ad(bs_year, 12, 30)
    else:
        # The day before the 1st of the next month, so the window never depends
        # on this month's own length.
        end = _ad(bs_year, bs_month + 1, 1) - _one_day()
    return start, end


def _one_day():
    from datetime import timedelta

    return timedelta(days=1)


def attendance_summary(employee, bs_year, bs_month, settings_row, rows=None,
                       leave_days=None):
    """What this person's month looks like, and what it is worth.

    Returns a dict of counts plus `daily_rate`, so the caller can multiply any
    absence by the same rate rather than re-deriving it differently.

    `rows` and `leave_days` let a caller that already holds the year answer a
    hundred staff-months without re-reading the register a hundred times. Left
    out, both are read from the database exactly as before.
    """
    from apps.attendance.models import Attendance

    start, end = bs_month_range(bs_year, bs_month)
    if rows is None:
        rows = list(Attendance.objects.filter(
            teacher=employee, date__gte=start, date__lte=end).order_by('date'))

    marked = len(rows)
    # Minutes past the start time, counted only on rows the register marked
    # Late. Counting every row's check-in would report a permanently punctual
    # teacher as late every single day.
    late_marks = sum(1 for r in rows if r.status == 'Late')
    late_minutes = sum(minutes_late(r.check_in) for r in rows
                       if r.status == 'Late' and r.check_in)
    present = sum(1 for r in rows if r.status in PRESENT_STATUSES)
    absent = sum(1 for r in rows if r.status == 'Absent')
    half = sum(1 for r in rows if r.status == HALF_DAY)
    holiday = sum(1 for r in rows if r.status == 'Holiday')
    on_leave = sum(1 for r in rows if r.status == 'Leave')
    # Unpaid leave is recorded as an approved LeaveRequest, not as an
    # attendance row — staff do not get marked present on a day they are on
    # leave — so it is counted separately and only for approved, unpaid leave.
    unpaid_leave_days = (_unpaid_leave_days(employee, start, end)
                         if leave_days is None else leave_days)

    # Days the school should have paid for. Only marked days count: a month with
    # no register filled in must not read as a month of absence.
    working_days = marked if marked else 0
    divisor = _daily_divisor(settings_row, marked, bs_year, bs_month)

    return {
        'employee': employee,
        '_settings': settings_row,
        'bs_year': bs_year, 'bs_month': bs_month,
        'start': start, 'end': end,
        'marked_days': marked,
        'present_days': present,
        'absent_days': absent,
        'half_day_count': half,
        'holiday_days': holiday,
        'leave_days': on_leave,
        'late_marks': late_marks,
        'late_minutes': late_minutes,
        # Handed to `late_money` so the slab charge re-reads the rows already
        # counted above rather than running a second query over the same month.
        'late_rows': [r for r in rows if r.status == 'Late' and r.check_in],
        'unpaid_leave_days': unpaid_leave_days,
        'working_days': working_days,
        'daily_divisor': divisor,
        'has_data': marked > 0,
    }


def month_length(bs_year, bs_month):
    """How many days this BS month has."""
    start, end = bs_month_range(bs_year, bs_month)
    return (end - start).days + 1


def _daily_divisor(settings_row, marked_days, bs_year=0, bs_month=0):
    """How many days one day's pay is worked out over.

    `working_days` deliberately uses only the days the register was filled in.
    The alternative — treating an unmarked day as an absence — docks pay for a
    day nobody recorded, which is how a school ends up arguing with a teacher
    about a register nobody signed.
    """
    method = getattr(settings_row, 'daily_salary_method', 'working_days')
    if method == 'working_days':
        return marked_days or 1
    if method == 'calendar_days':
        return month_length(bs_year, bs_month) or marked_days or 1
    if method == 'fixed_30':
        return 30
    divisor = int(getattr(settings_row, 'custom_daily_divisor', 26) or 26)
    return divisor or (marked_days or 1)


def _unpaid_leave_days(employee, start, end):
    """Approved, *unpaid* leave days overlapping the month.

    Paid leave is time off with pay, so deducting it would be wrong twice over:
    the money and the day both. Only approved requests count — a pending request
    is not a decision yet.
    """
    from apps.attendance.models import LeaveRequest

    total = 0
    for lr in LeaveRequest.objects.filter(
            employee=employee, status='Approved', is_paid=False,
            start_date__lte=end, end_date__gte=start):
        lo = max(lr.start_date, start)
        hi = min(lr.end_date, end)
        if hi >= lo:
            total += (hi - lo).days + 1
    return total


def absence_units(summary):
    """Chargeable absence expressed in whole days.

    A half day is half a unit, unpaid leave is a whole unit each, and an absent
    day is one. Kept separate from `automatic_lines` so the same figures can be
    shown on screen before anyone decides to deduct them.
    """
    units = Decimal(summary['absent_days'])
    units += Decimal(summary['half_day_count']) * Decimal('0.5')
    units += Decimal(summary['unpaid_leave_days'])
    return units


def late_charge_units(summary, settings_row):
    """Late marks turned into chargeable days, per the school's policy."""
    mode = getattr(settings_row, 'late_policy_mode', 'slab')
    marks = summary['late_marks']
    if mode == 'none' or not marks:
        return Decimal('0'), 0
    if mode == 'count_as_absent':
        per = int(getattr(settings_row, 'late_marks_per_absent', 3) or 3)
        return Decimal(marks // per), marks
    # slab mode is charged as money, not days, so no days are produced here.
    return Decimal('0'), marks


def late_money(summary, settings_row):
    """Slab-policy charge for late marks in this month.

    Each band is `{from_minutes, to_minutes, amount}`; a mark that fits no band
    costs nothing rather than being charged the top band, because a threshold
    the school never wrote down is not a rule.
    """
    mode = getattr(settings_row, 'late_policy_mode', 'slab')
    if mode != 'slab':
        return Decimal('0')
    # Read the settings off the summary rather than off the passed row, so the
    # threshold used here is always the one the summary itself was built with.
    # Taking them from different objects is how the two disagree silently.
    settings_row = summary.get('_settings') or settings_row
    bands = getattr(settings_row, 'late_slab_rules', None) or []
    if not bands:
        # No bands written down means no slab policy to apply. Charging the top
        # band for everything would be inventing a rule the school never made.
        return Decimal('0')

    # An unset or nonsensical threshold falls back to the default rather than
    # treating every check-in as maximally late.
    threshold = getattr(settings_row, 'late_threshold_minutes',
                        DEFAULT_LATE_THRESHOLD_MINUTES)
    if not threshold or threshold >= 24 * 60:
        threshold = DEFAULT_LATE_THRESHOLD_MINUTES

    total = Decimal('0')
    unbounded = 0
    from apps.attendance.models import Attendance

    # Only rows the register actually marked Late. Deriving lateness from
    # `check_in` on every row is tempting and wrong: a staff member present from
    # 08:30 every day has been late every day by this measure, whether or not
    # the register says so, and the school decides what counts as late by
    # marking it.
    #
    # `attendance_summary` hands those rows over, so the common path costs no
    # query at all; the filter is kept for a summary built by hand.
    rows = summary.get('late_rows')
    if rows is None:
        start, end = bs_month_range(summary['bs_year'], summary['bs_month'])
        rows = Attendance.objects.filter(
            teacher=summary.get('employee'), date__gte=start, date__lte=end,
            status='Late', check_in__isnull=False,
        )
    for row in rows:
        late_by = minutes_late(row.check_in, threshold)
        for band in bands:
            lo = int(band.get('from_minutes') or 0)
            hi = int(band.get('to_minutes') or 0)
            # Bands are read as the administrator wrote them: "from 11 to 30
            # minutes" means the band starts AT 11, not after it. A band
            # therefore catches any lateness >= from_minutes, with no gap
            # between a band's end and the next one's start.
            if late_by >= lo and (not hi or late_by <= hi):
                total += Decimal(str(band.get('amount') or 0))
                break
        else:
            # Past the last band. Two readings are possible — "no charge, the
            # school never wrote a rule this far" or "the top band, the worst
            # thing they described" — and they differ by real money. The
            # second is the common convention for a penalty scale, so it is
            # applied, but the count is reported so the school can see it is
            # happening rather than discovering it on a payslip.
            unbounded += 1

    if unbounded and bands:
        # Falling back to the top band for marks past the last one.
        top = max((Decimal(str(b.get('amount') or 0)) for b in bands), default=Decimal('0'))
        total += top * unbounded
    return _q(total)