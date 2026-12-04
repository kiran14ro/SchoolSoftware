"""Recompute every Bikram Sambat mirror column from its Gregorian date.

Several apps store a pair such as ``date`` + ``date_bs`` or
``start_date`` + ``start_date_bs``. The ``*_bs`` column is only a display
mirror, but old imports and seed scripts wrote year names ("2083/084") or
blank values into it. This command walks every model that has such a pair and
rewrites the mirror from the canonical Gregorian date.

Run it after a bulk import, or any time a date screen looks out of sync:

    python manage.py sync_bs_dates --dry-run
    python manage.py sync_bs_dates
"""
from django.apps import apps
from django.core.management.base import BaseCommand
from django.db import models

from nepali_datetime import date as nepali_date


class Command(BaseCommand):
    help = "Recompute Bikram Sambat mirror fields (*_bs) from their AD dates."

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Report what would change without writing to the database.',
        )

    def handle(self, *args, **options):
        dry_run = options['dry_run']
        checked = changed = skipped = 0

        for model in apps.get_models():
            fields = {
                field.name: field
                for field in model._meta.get_fields()
                if hasattr(field, 'attname')
            }
            for name, field in list(fields.items()):
                if not name.endswith('_bs'):
                    continue
                base_name = name[:-3]
                base_field = fields.get(base_name)
                if not isinstance(base_field, models.DateField):
                    continue

                updates = []
                for obj in model.objects.all().only('pk', base_name, name):
                    checked += 1
                    ad = getattr(obj, base_name)
                    if ad is None:
                        continue
                    try:
                        expected = str(nepali_date.from_datetime_date(ad))
                    except Exception:
                        # Dates before 1918 have no BS equivalent in the table.
                        skipped += 1
                        continue
                    current = (getattr(obj, name) or '').strip()
                    if current != expected:
                        updates.append((obj.pk, expected))

                if not updates:
                    continue
                changed += len(updates)
                self.stdout.write(
                    f'{model._meta.label}.{name}: '
                    f'{len(updates)} row(s) would be corrected'
                    + (' (dry run)' if dry_run else '')
                )
                if dry_run:
                    for pk, expected in updates[:5]:
                        self.stdout.write(f'    pk={pk} -> {expected}')
                    continue
                for pk, expected in updates:
                    model.objects.filter(pk=pk).update(**{name: expected})

        self.stdout.write(
            self.style.SUCCESS(
                f'Checked {checked} date/BS pair(s); corrected {changed}; '
                f'skipped {skipped} out-of-range date(s).'
            )
        )
