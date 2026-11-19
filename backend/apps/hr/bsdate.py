"""Salary periods run on the Bikram Sambat calendar, not the Gregorian one.

A Nepali school's financial year starts on 1 Baisakh and its months are
Baisakh..Chaitra. Mixing in AD months silently mislabels every period: an AD
October is BS Ashwin, month 6, not month 10 - so a school six months into its
year looks ten months in and the pay grid offers to pay salary for months that
have not happened yet.

Everything here is derived from one conversion so the pay grid, the salary run
and the stored payslips can never disagree about which month "now" is.
"""

from django.utils import timezone
from nepali_date_converter import english_to_nepali_converter, nepali_to_english_converter

# 1-indexed to match Payslip.month, which is 1..12 the way Baisakh is.
BS_MONTH_NAMES = [
    '', 'Baisakh', 'Jestha', 'Ashad', 'Shrawan', 'Bhadra', 'Ashwin',
    'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra',
]


def bs_today(ad_date=None):
    """Today as (bs_year, bs_month, bs_day)."""
    d = ad_date or timezone.localdate()
    bs = english_to_nepali_converter(d.year, d.month, d.day)
    return _parts(bs)


def bs_now(ad_date=None):
    """Today as (bs_year, bs_month) - the period a payroll run defaults to."""
    y, m, _ = bs_today(ad_date)
    return y, m


def _parts(bs):
    """Normalise whatever the converter returns into ints.

    The package is inconsistent across versions - some builds hand back a
    date-like object, others a plain 'YYYY-MM-DD' string - so read it once
    here instead of guessing at each call site.
    """
    if hasattr(bs, 'year') and hasattr(bs, 'month') and hasattr(bs, 'day'):
        return int(bs.year), int(bs.month), int(bs.day)
    y, m, d = str(bs).split('-')[:3]
    return int(y), int(m), int(d)


def bs_year_bounds(bs_year):
    """The AD window that a whole BS year covers.

    BS year N runs 1 Baisakh N to the last day of Chaitra N, and each BS year
    spans parts of two AD years. Used by the migration command and by year
    validation.

    Converted BS -> AD, which is the opposite direction to `bs_today` above.
    Getting these two the wrong way round is silent for small years and an
    OverflowError for real ones, so both are imported by name.
    """
    return (nepali_to_english_converter(bs_year, 1, 1),
            nepali_to_english_converter(bs_year, 12, 30))


def ad_to_bs_period(ad_date):
    """An AD date as the (bs_year, bs_month) a payslip for it belongs to."""
    y, m, _ = bs_today(ad_date)
    return y, m


def month_name(month):
    return BS_MONTH_NAMES[month] if 1 <= month <= 12 else str(month)