"""Date parsing shared by every API serializer.

The office enters Bikram Sambat dates by hand and different screens/clients send
``2083-04-15``, ``2083/04/15``, ``2083.04.15``, day-first values or even an ISO
timestamp. DRF's stock ``DateField`` only accepts strict ISO and answers with
"Date has wrong format", which is not useful. These helpers accept every shape
a person realistically types and treat a year of 2070+ as Bikram Sambat.
"""
import re

NEPALI_DIGITS = str.maketrans('०१२३४५६७८९', '0123456789')

BAD_DATE_MESSAGE = (
    'Enter a date like 2083-01-02 (BS) or 2026-04-15 (AD). '
    'The year, month and day can be separated by - / or .'
)


def date_numbers(value):
    """Pull three integers out of the many date spellings people use.

    Handles ``2083-01-02``, ``2083/01/02``, ``2083.01.02``, ``15-01-2083``,
    ISO timestamps such as ``2083-01-02T00:00:00.000Z`` and Nepali digits.
    Returns ``(year, month, day)`` or ``None``.
    """
    if not isinstance(value, str):
        return None
    text = value.strip().translate(NEPALI_DIGITS)
    if not text:
        return None
    groups = re.findall(r'\d+', text)
    if len(groups) < 3:
        return None
    first, second, third = groups[0], groups[1], groups[2]
    # Prefer the leading three numbers. If the first group is a short day and
    # the last is a four-digit year, the office typed day-first.
    if len(first) <= 2 and len(third) == 4:
        year, month, day = int(third), int(second), int(first)
    else:
        year, month, day = int(first), int(second), int(third)
    if not (1 <= month <= 12 and 1 <= day <= 31):
        return None
    return year, month, day


def bs_to_gregorian(year, month, day):
    """Convert a Bikram Sambat date to a ``datetime.date`` (or ``None``)."""
    from datetime import date

    try:
        from nepali_date_converter import nepali_to_english_converter
        converted = nepali_to_english_converter(year, month, day)
        return date.fromisoformat(str(converted))
    except Exception:
        pass
    try:
        from nepali_datetime import date as nd
        return nd(year, month, day).to_datetime_date()
    except Exception:
        return None


def parse_date_value(value):
    """Best-effort parser shared by date fields and validators.

    A year of 2070 or more is treated as Bikram Sambat and converted to AD.
    Anything else is Gregorian. Returns a ``date`` or ``None``.
    """
    from datetime import date

    numbers = date_numbers(value)
    if not numbers:
        return None
    year, month, day = numbers
    if year >= 2070:
        return bs_to_gregorian(year, month, day)
    try:
        return date(year, month, day)
    except ValueError:
        return None


def parse_bs_date(value):
    """Parse a value that is meant to be Bikram Sambat, returning AD."""
    numbers = date_numbers(value)
    if not numbers:
        return None
    year, month, day = numbers
    # A BS mirror field that somehow contains a Gregorian year still works if
    # it is a real Gregorian date; the UI likes to mix the two up.
    if year < 2070:
        from datetime import date
        try:
            return date(year, month, day)
        except ValueError:
            return None
    return bs_to_gregorian(year, month, day)


def ad_to_bs_string(value):
    """Format an AD date as a Bikram Sambat ``YYYY-MM-DD`` string."""
    try:
        from nepali_datetime import date as nd
        return str(nd.from_datetime_date(value))
    except Exception:
        return ''
