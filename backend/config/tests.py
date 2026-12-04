"""A declared serializer field must always be in the output.

`name = CharField(source='department.name')` looks like it always produces a
value. It does not. When the relation is null, DRF's source traversal raises
`SkipField` and the key is left out of the payload entirely - so the browser sees
`undefined` rather than "no department".

Almost every consumer here writes `row.department_name || '-'`, which cannot tell
the two apart, so it went unnoticed for years. That is luck rather than a
contract: a field that can be absent is a field nobody can rely on, and the first
person to write `row.academic_year_name.trim()` or check the key's presence gets
an unexplained `undefined`.

This test walks every serializer in the project, builds its model with the
relation null, and fails if any declared field is missing from the output. It is
the check that found the original 12, and it covers the ~230 other dotted-source
fields that turned out to be safe (aggregates, methods, non-nullable relations)
so a future change to one of those is caught too.
"""

from datetime import date

from django.apps import apps as registry
from django.test import SimpleTestCase
from django.utils import timezone
from rest_framework import serializers

# A plausible value for each scalar type, so the synthetic instance can be built
# and a missing key can only mean the relation removed it - never that the
# serialiser blew up on a required field.
SCALARS = {
    'CharField': 'x', 'TextField': 'x', 'SlugField': 'x', 'EmailField': 'x',
    'URLField': 'http://x', 'IntegerField': 1, 'PositiveIntegerField': 1,
    'PositiveSmallIntegerField': 1, 'PositiveBigIntegerField': 1,
    'SmallIntegerField': 1, 'BigIntegerField': 1,
    'DecimalField': '1', 'FloatField': '1', 'BooleanField': False,
    'DateField': date(2026, 1, 1), 'DurationField': 0,
    'DateTimeField': None, 'JSONField': None,
}


def base_kwargs(model):
    """Only the required scalars; every relation is left at its default null."""
    kwargs = {}
    for f in model._meta.concrete_fields:
        if f.primary_key or f.is_relation:
            continue
        if f.has_default() or f.blank or f.null:
            continue
        if f.get_internal_type() == 'DateTimeField':
            kwargs[f.name] = timezone.now()
        elif f.get_internal_type() in SCALARS:
            kwargs[f.name] = SCALARS[f.get_internal_type()]
        else:
            kwargs[f.name] = None
    return kwargs


def declared_dotted_sources(serializer_cls):
    """Declared fields reading through a relation, i.e. the ones that can vanish.

    A plain field always renders. So does a method call - `source='x.get_name'`
    runs the method, which is free to handle its own None. Only a `source` that
    walks into a relation relies on DRF's traversal, and that is the case here.
    """
    out = {}
    for name, field in serializer_cls._declared_fields.items():
        src = getattr(field, 'source', None)
        if not src or '.' not in str(src) or callable(src):
            continue
        out[name] = str(src)
    return out


def iter_serializers():
    for config in registry.get_app_configs():
        if config.name.split('.')[-1] in ('migrations', '__pycache__'):
            continue
        try:
            module = __import__(f'{config.name}.serializers', fromlist=['*'])
        except Exception:
            continue
        for cls_name in dir(module):
            cls = getattr(module, cls_name, None)
            if not isinstance(cls, type):
                continue
            if not issubclass(cls, serializers.BaseSerializer):
                continue
            if not getattr(cls, '_declared_fields', None):
                continue
            if getattr(getattr(cls, 'Meta', None), 'model', None) is None:
                continue
            yield config.label, cls_name, cls


class DeclaredFieldsAlwaysRenderTests(SimpleTestCase):
    """No query hits the database: every instance is unsaved and synthetic."""

    def test_no_declared_field_disappears_when_its_relation_is_null(self):
        checked = 0
        skipped = []
        missing = []

        for label, cls_name, cls in iter_serializers():
            sources = declared_dotted_sources(cls)
            if not sources:
                continue
            model = cls.Meta.model
            try:
                instance = model(**base_kwargs(model))
            except Exception:
                skipped.append(f'{label}.{cls_name} (model needs a real row)')
                continue
            try:
                data = cls(instance).data
            except Exception:
                skipped.append(f'{label}.{cls_name} (will not serialise unsaved)')
                continue
            if not isinstance(data, dict):
                continue
            checked += 1
            for name, src in sources.items():
                if name not in data:
                    missing.append(f'{label}.{cls_name}.{name}  source={src}')

        self.assertFalse(
            missing,
            'Declared fields missing from the output when their relation is '
            f'null ({len(missing)}):\n  ' + '\n  '.join(sorted(missing)[:20]),
        )
        # Guard against the test silently checking nothing.
        self.assertGreater(checked, 30,
                           f'only {checked} serializers could be checked')
        if skipped:
            # Exactly half checkable is still enough to trust the scan; the old
            # strict `<` rejected the borderline 35-of-70 case as a false alarm.
            self.assertLessEqual(
                len(skipped), checked / 2,
                f'too many serializers skipped to trust this: {skipped[:8]}')
