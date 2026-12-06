"""Fix all date / date_BS mismatches across the project.

Scans every model that stores Gregorian date field(s) and matching Nepali
``date_bs`` field(s), and repairs any inconsistency:

  * ``date`` set, ``date_bs`` missing/wrong  -> recompute ``date_bs`` from ``date``
  * ``date_bs`` set, ``date`` missing       -> recompute ``date`` from ``date_bs``
  * both set but disagree                   -> recompute ``date_bs`` from ``date``
                                            (Gregorian date is source of truth)

A single model may have several pairs (e.g. Invoice has issue_date,
due_date, paid_date). All of them are checked independently.

Run with ``--apply`` to actually write changes; without it the command only
reports what would change (dry run).
"""

from django.core.management.base import BaseCommand
from django.apps import apps
from django.db import models, transaction
from apps.utils.date_utils import ad_to_bs, bs_to_ad

DATE_FIELD_NAMES = [
    'date', 'paid_date', 'issue_date', 'due_date', 'start_date', 'end_date',
    'admission_date', 'joining_date', 'effective_date', 'contract_end_date',
    'citizenship_issue_date', 'payment_date', 'expiry_date', 'last_working_date',
    'assessment_date', 'remedial_date', 'statement_date', 'reconciled_date',
    'cheque_date', 'reference_date', 'applied_date', 'purchase_date', 'trip_date',
]


def date_bs_pairs(model):
    """Return [(ad_field, bs_field), ...] for every date+date_bs pair on model."""
    flds = {f.name: f for f in model._meta.get_fields()}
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


class Command(BaseCommand):
    help = 'Repair all date <-> date_bs mismatches across the project'

    def add_arguments(self, parser):
        parser.add_argument(
            '--apply', action='store_true',
            help='Actually write fixes to the database (default is dry run).',
        )

    def handle(self, *args, **options):
        apply = options['apply']
        total_checked = 0
        total_fixed = 0
        by_model = {}

        for model in apps.get_models():
            pairs = date_bs_pairs(model)
            if not pairs:
                continue
            model_name = f'{model._meta.app_label}.{model.__name__}'
            model_fixed = 0
            qs = model.objects.all()
            to_save = []

            for obj in qs:
                changed = False
                for ad_field, bs_field in pairs:
                    total_checked += 1
                    ad_val = getattr(obj, ad_field, None)
                    bs_val = getattr(obj, bs_field, None) or ''

                    if ad_val:
                        expected_bs = ad_to_bs(ad_val)
                        if bs_val != expected_bs:
                            setattr(obj, bs_field, expected_bs)
                            changed = True
                    elif bs_val:
                        computed_ad = bs_to_ad(bs_val)
                        if computed_ad is not None:
                            setattr(obj, ad_field, computed_ad)
                            changed = True

                if changed:
                    to_save.append(obj)
                    model_fixed += 1
                    total_fixed += 1

            if apply and to_save:
                with transaction.atomic():
                    for obj in to_save:
                        obj.save()

            if model_fixed:
                by_model[model_name] = model_fixed
                self.stdout.write(
                    f'  {model_name}: {model_fixed} record(s) need fix'
                )

        self.stdout.write('')
        self.stdout.write(f'Field-pairs checked: {total_checked}')
        self.stdout.write(f'Records needing fix: {total_fixed}')
        if by_model:
            self.stdout.write('')
            self.stdout.write('Breakdown:')
            for name, n in sorted(by_model.items()):
                self.stdout.write(f'  {name}: {n}')
        if not apply:
            self.stdout.write('')
            self.stdout.write(
                'This was a dry run. Re-run with --apply to write the fixes.'
            )
