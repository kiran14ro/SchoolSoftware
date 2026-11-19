"""Shared serializer behaviour.

Lives next to `pagination.py` rather than inside an app because it is a
cross-cutting concern: several unrelated apps hit the same DRF behaviour and
none of them should have to re-implement the fix.
"""

from rest_framework import serializers

# What a field should render as when the relation it reads is null. Chosen by
# the field's own type so a count reads 0 rather than "", and a flag reads False
# rather than "False" - the same distinction the field would have made had the
# relation been present.
EMPTY_FOR = {
    serializers.IntegerField: 0,
    serializers.FloatField: 0.0,
    serializers.DecimalField: 0,
    serializers.BooleanField: False,
    serializers.DateField: None,
    serializers.DateTimeField: None,
}
DEFAULT_EMPTY = ''


class NullSafeRelatedFieldsMixin:
    """Keep declared fields in the output even when their relation is null.

    `CharField(source='department.name')` looks like it always produces a value.
    It does not. When `department` is null, DRF's source traversal raises
    `SkipField` and the key is left out of the payload *entirely* - so the
    browser sees `undefined` rather than "no department", and the difference
    matters to anything that checks for the key, measures it, or hands it to a
    function expecting a string.

    Most consumers here write `row.department_name || '-'` and cannot tell the
    two apart, which is why this went unnoticed. That is luck, not a contract:
    a declared field that can be absent is a field nobody can rely on.

    The value is filled in from the field's own type, so the fix is correct for
    counts and flags as well as names, and it happens on the way out - the
    declared field, its `source`, and its validation are all left alone.
    """

    def to_representation(self, instance):
        data = super().to_representation(instance)

        for name, field in getattr(self, '_declared_fields', {}).items():
            if name in data:
                continue
            source = getattr(field, 'source', None)
            if not source or callable(source):
                # A plain field or a method call. Either it rendered or nothing
                # can say it was skipped, so leave it alone.
                continue
            for base, empty in EMPTY_FOR.items():
                if isinstance(field, base):
                    data[name] = empty
                    break
            else:
                data[name] = DEFAULT_EMPTY

        return data
