"""Automatic AD <-> BS date sync for every model with date + date_bs pairs.

Connected as a ``pre_save`` signal so that any create/update — via the API,
the admin, or the shell — keeps every Gregorian date and its Nepali date_bs
in sync:

  * ``date`` set, ``date_bs`` missing/wrong  -> recompute ``date_bs`` from ``date``
  * ``date_bs`` set, ``date`` missing       -> recompute ``date`` from ``date_bs``
  * both set but disagree                   -> recompute ``date_bs`` from ``date``
                                            (Gregorian date is source of truth)

A single model may have several pairs (e.g. Invoice has issue_date,
due_date, paid_date). All of them are synced independently.

Import this module (from ``config/settings.py``) so the ``@receiver``
decorator connects the signal at startup.
"""

from django.apps import apps as django_apps
from django.db import models
from django.db.models.signals import pre_save
from django.dispatch import receiver

from apps.utils.date_utils import ad_to_bs, bs_to_ad

DATE_FIELD_NAMES = [
    'date', 'paid_date', 'issue_date', 'due_date', 'start_date', 'end_date',
    'admission_date', 'joining_date', 'effective_date', 'contract_end_date',
    'citizenship_issue_date', 'payment_date', 'expiry_date', 'last_working_date',
    'assessment_date', 'remedial_date', 'statement_date', 'reconciled_date',
    'cheque_date', 'reference_date', 'applied_date', 'purchase_date', 'trip_date',
]


def date_bs_pairs(sender):
    """Return [(ad_field, bs_field), ...] for every date+date_bs pair on sender."""
    flds = {f.name: f for f in sender._meta.get_fields()}
    pairs = []
    for name in DATE_FIELD_NAMES:
        f = flds.get(name)
        if not f or not isinstance(f, models.DateField):
            continue
        bs_field = name + '_bs'
        if bs_field not in flds:
            continue
        if not isinstance(flds[bs_field], models.CharField):
            continue
        pairs.append((name, bs_field))
    return pairs


@receiver(pre_save)
def sync_date_bs_on_save(sender, instance, **kwargs):
    """Auto-sync every date_bs <-> date pair before any save."""
    for ad_field, bs_field in date_bs_pairs(sender):
        ad_val = getattr(instance, ad_field, None)
        bs_val = getattr(instance, bs_field, None) or ''

        if ad_val:
            expected_bs = ad_to_bs(ad_val)
            if bs_val != expected_bs:
                setattr(instance, bs_field, expected_bs)
        elif bs_val:
            computed_ad = bs_to_ad(bs_val)
            if computed_ad is not None:
                setattr(instance, ad_field, computed_ad)
