"""Keep every ``*_bs`` mirror column in step with its Gregorian date.

Most apps store a pair such as ``date`` + ``date_bs`` or
``start_date`` + ``start_date_bs``. The ``*_bs`` value is a display mirror, so
it must never drift when a record is edited through the API, the Django admin
or a script. The rules are deliberately conservative:

* a blank mirror is always filled from the AD date;
* if the AD date changed and the mirror was left untouched, the mirror follows;
* if the client explicitly sent a new BS value, it is kept as-is (the screen
  wins; the serializer is responsible for converting it to AD).
"""
from django.db import models
from django.db.models.signals import pre_save
from django.dispatch import receiver

from nepali_datetime import date as nepali_date


def bs_mirror_pairs(model):
    """Yield ``(ad_field_name, bs_field_name)`` pairs for a model."""
    fields = {
        field.name: field
        for field in model._meta.get_fields()
        if hasattr(field, 'attname')
    }
    for name, field in fields.items():
        if not name.endswith('_bs'):
            continue
        base = fields.get(name[:-3])
        if isinstance(base, models.DateField):
            yield base.name, name


@receiver(pre_save)
def fill_bs_mirrors(sender, instance, **kwargs):
    pairs = list(bs_mirror_pairs(sender))
    if not pairs:
        return

    old = None
    if instance.pk:
        names = [name for pair in pairs for name in pair]
        old = sender.objects.filter(pk=instance.pk).only(*names).first()

    for ad_name, bs_name in pairs:
        ad = getattr(instance, ad_name, None)
        if ad is None:
            continue
        current = (getattr(instance, bs_name, '') or '').strip()
        old_ad = getattr(old, ad_name, None) if old is not None else None
        old_bs = (getattr(old, bs_name, '') or '').strip() if old is not None else ''

        should_fill = not current
        if old is not None and ad != old_ad and current == old_bs:
            # The AD side moved but the mirror did not: it is stale.
            should_fill = True

        if should_fill:
            try:
                setattr(instance, bs_name, str(nepali_date.from_datetime_date(ad)))
            except Exception:
                # Dates outside the BS table (before 1918) have no mirror.
                pass
