"""Teach every DRF serializer date field the same tolerant rules.

Dates appear in almost every module (admissions, attendance, fees, exams, HR,
library, transport, accounting...). Fixing one serializer at a time kept
missing fields, so the stock ``rest_framework.serializers.DateField`` is made
tolerant once at startup:

* Bikram Sambat years (2070+) are converted to AD;
* ``-``, ``/``, ``.``, day-first and ISO timestamps are accepted;
* on a PATCH a blank value skips the field instead of raising;
* the error message tells the user what to type instead of "wrong format".

The patch only changes parsing. Values are still returned as ``datetime.date``
so model fields, filtering and validation behave exactly as before.
"""
from rest_framework import serializers

from .dates import BAD_DATE_MESSAGE, parse_date_value

_original_to_internal_value = serializers.DateField.to_internal_value


def _tolerant_to_internal_value(self, value):
    if value is None or (isinstance(value, str) and not value.strip()):
        if getattr(getattr(self, 'root', None), 'partial', False):
            raise serializers.SkipField()
        return _original_to_internal_value(self, value)
    if isinstance(value, str):
        parsed = parse_date_value(value)
        if parsed is not None:
            return parsed
        self.fail('invalid')
    return _original_to_internal_value(self, value)


def install():
    """Idempotently apply the patch (safe across autoreload)."""
    if getattr(serializers.DateField, '_schoolsoftware_tolerant', False):
        return
    serializers.DateField.to_internal_value = _tolerant_to_internal_value
    serializers.DateField.default_error_messages = {
        **serializers.DateField.default_error_messages,
        'invalid': BAD_DATE_MESSAGE,
    }
    serializers.DateField._schoolsoftware_tolerant = True
