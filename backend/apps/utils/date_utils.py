"""AD <-> BS (Bikram Sambat) date conversion utilities for the backend.

Mirrors the frontend ``frontend/src/utils/nepaliDate.ts`` so the same date
appears everywhere regardless of whether it was entered as a Gregorian (AD)
date or a Nepali (BS) date.

Every model that stores both a ``date`` (``DateField``) and a ``date_bs``
(``CharField``) pair must keep them in sync:
  * If only ``date`` is supplied -> compute ``date_bs = ad_to_bs(date)``
  * If only ``date_bs`` is supplied -> compute ``date = bs_to_ad(date_bs)``
"""

from datetime import date as Date
import nepali_date_converter as ndc


def ad_to_bs(ad_date):
    """Convert a Gregorian date to a BS string ``YYYY-MM-DD``.

    Accepts a ``datetime.date``, ``datetime.datetime`` or an ISO string.
    Returns ``''`` for empty / unparseable input.
    """
    if ad_date is None:
        return ''
    if isinstance(ad_date, str):
        ad_date = ad_date.strip()
        if not ad_date:
            return ''
        try:
            ad_date = Date.fromisoformat(ad_date)
        except ValueError:
            return ''
    if isinstance(ad_date, Date):
        return ndc.english_to_nepali_converter(
            ad_date.year, ad_date.month, ad_date.day
        )
    return ''


def bs_to_ad(bs_date):
    """Convert a BS string ``YYYY-MM-DD`` to a Gregorian ``datetime.date``.

    Returns ``None`` for empty / unparseable input.
    """
    if not bs_date:
        return None
    bs_date = str(bs_date).strip()
    if not bs_date:
        return None
    try:
        parts = [int(p) for p in bs_date.split('-')]
        if len(parts) != 3:
            return None
        y, m, d = parts
        # nepali_to_english_converter returns a string "YYYY-MM-DD"
        iso = ndc.nepali_to_english_converter(y, m, d)
        y2, m2, d2 = (int(p) for p in str(iso).split('-'))
        return Date(y2, m2, d2)
    except (ValueError, TypeError, IndexError):
        return None


def bs_to_ad_str(bs_date):
    """Convert a BS string to an ISO ``YYYY-MM-DD`` string (or ``''``)."""
    d = bs_to_ad(bs_date)
    return d.isoformat() if d else ''
