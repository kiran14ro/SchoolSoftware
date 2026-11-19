"""Diagnose and optionally backfill staff_type on existing employees.

The Staff Management module adds `Employee.staff_type`, but every employee that
predates it has NULL there, so the directory's Staff Type column and the
teaching/non-teaching split stay empty until someone assigns them.

This command reports the situation and can fill it in from the designation
name. It never deletes or merges rows - duplicate designations are reported
for a human to decide, because merging them would rewrite history.
"""
import re
from collections import defaultdict

from django.core.management.base import BaseCommand
from django.db.models import Count

from apps.hr.models import Designation, Employee, StaffType


def slug(s):
    return re.sub(r'[^a-z0-9]+', '', (s or '').lower())


class Command(BaseCommand):
    help = 'Report duplicate designations and backfill Employee.staff_type'

    def add_arguments(self, parser):
        parser.add_argument('--apply', action='store_true',
                            help='Write the inferred staff_type. Without it, only report.')
        parser.add_argument('--dry-run', action='store_true',
                            help='Report what --apply would change (default behaviour).')

    def handle(self, *args, **options):
        apply = options['apply'] and not options['dry_run']

        total = Employee.objects.count()
        missing = Employee.objects.filter(staff_type__isnull=True)
        self.stdout.write(f'Employees: {total}   without staff_type: {missing.count()}')

        # --- duplicate designations -------------------------------------
        by_name = defaultdict(list)
        for d in Designation.objects.annotate(n=Count('employees')):
            by_name[(d.name or '').strip().lower()].append(d)

        dupes = {k: v for k, v in by_name.items() if len(v) > 1}
        if dupes:
            self.stdout.write(self.style.WARNING(
                f'\nDuplicate designation names ({len(dupes)}):'))
            for name, rows in sorted(dupes.items()):
                total_n = sum(r.n or 0 for r in rows)
                self.stdout.write(f'  "{rows[0].name}" x{len(rows)}  '
                                  f'({total_n} employees)')
                for r in rows:
                    self.stdout.write(f'      id={r.id:>4}  code={r.code:<20} n={r.n}')
            self.stdout.write(self.style.WARNING(
                '  These are separate rows for the same job. Merging them would '
                'rewrite staff history, so nothing was changed. Fix them in '
                'Setup > Staff Management > Designations.'))
        else:
            self.stdout.write(self.style.SUCCESS('No duplicate designation names.'))

        if not missing.exists():
            self.stdout.write(self.style.SUCCESS('Every employee already has a staff_type.'))
            return

        # --- infer staff_type from the designation name --------------------
        types = {slug(s.name): s for s in StaffType.objects.all()}
        rows = []
        unmatched = []
        ambiguous = []
        for e in missing.select_related('designation', 'staff_type'):
            d = e.designation
            if not d:
                unmatched.append((e, 'no designation'))
                continue
            key = slug(d.name)
            st = types.get(key)
            if st is not None:
                rows.append((e, st))
                continue

            # "Coordinator" is part of "Academic Coordinator". Accept it only
            # when exactly one staff type contains the name, so a genuine
            # choice is reported instead of guessed.
            partial = [s for k, s in types.items() if key and key in k]
            if len(partial) == 1:
                rows.append((e, partial[0]))
            elif len(partial) > 1:
                ambiguous.append((e, d.name,
                                  ', '.join(sorted(s.name for s in partial))))
            else:
                unmatched.append((e, f'designation "{d.name}" has no matching staff type'))

        by_type = defaultdict(list)
        for e, st in rows:
            by_type[st.name].append(e)

        self.stdout.write(f'\nInferred from designation: {len(rows)} employee(s)')
        for name, emps in sorted(by_type.items()):
            self.stdout.write(f'  {name:<28} {len(emps)}')
            for e in emps[:6]:
                self.stdout.write(f'      {e.employee_code}  {e.full_name}')
            if len(emps) > 6:
                self.stdout.write(f'      ... and {len(emps) - 6} more')

        if ambiguous:
            self.stdout.write(self.style.WARNING(
                f'\nAmbiguous - needs a human decision ({len(ambiguous)}):'))
            seen = set()
            for e, dname, options in ambiguous:
                if (dname, options) in seen:
                    continue
                seen.add((dname, options))
                n = sum(1 for x, _, _ in ambiguous if x.designation.name == dname)
                self.stdout.write(f'  "{dname}" ({n} staff) could be: {options}')
            self.stdout.write('  Set these in the Staff Directory, or add a '
                              'designation whose name matches a staff type.')

        if unmatched:
            self.stdout.write(self.style.WARNING(
                f'\nCould not infer ({len(unmatched)}):'))
            for e, why in unmatched[:10]:
                self.stdout.write(f'  {e.employee_code}  {e.full_name}  - {why}')
            if len(unmatched) > 10:
                self.stdout.write(f'  ... and {len(unmatched) - 10} more')

        if not apply:
            self.stdout.write(self.style.WARNING(
                '\nReport only. Re-run with --apply to write these values.'))
            return

        changed = 0
        for e, st in rows:
            e.staff_type = st
            e.save(update_fields=['staff_type', 'updated_at'])
            changed += 1
        self.stdout.write(self.style.SUCCESS(f'\nApplied staff_type to {changed} employee(s).'))
        self.stdout.write(f'Still unset: {Employee.objects.filter(staff_type__isnull=True).count()}')
