"""Collapse student rows that are copies of the same real student.

The demo seeders (`generate_sample_data.py`, `seed_full_demo.py`) drew names
from a short random list and rolled class/section/roll/phone independently, so
one pupil ended up stored three or four times over - same name, same class,
same section, same roll, same phone, a different father name and admission
number each time.  Those copies are indistinguishable in the app, and each one
carried its own copy of the session-opening invoice, so dues were counted up
to four times for a single child.

Deleting the copies outright would take their invoices, payments, attendance
and marks with them (every one of those FKs is CASCADE), so this command moves
that history onto the row that survives first:

* the survivor is the oldest copy of the pupil, so the first admission number
  issued for them - and their login - is the one that stays;
* a copy's invoice is dropped only when the survivor already bills the same
  day - that is the duplicated charge - otherwise it is moved across, and it
  is always moved when a payment or a refund already points at it
  (`PaymentItem.invoice` is PROTECT, so such an invoice cannot be deleted);
* every other student-scoped row is moved across too, and where a unique
  constraint says the survivor already has that exact row (same attendance
  day, same mark for the same exam and subject) the copy is dropped instead;
* only then are the duplicate student rows deleted.

Dry run by default; `--execute` performs it inside one transaction.
"""

from django.core.management.base import BaseCommand
from django.db import IntegrityError, connection, transaction
from django.db.models import Count

from apps.fees.models import Invoice
from apps.payments.models import Payment
from apps.students.models import Student


class UnsupportedCondition(Exception):
    """A partial-unique condition this command cannot evaluate in Python."""


# The fields that make two rows "the same student".  `father_name` and
# `admission_no` are deliberately absent: they are the two fields that differ
# between copies, and they are what the copies are told apart by.
GROUP_FIELDS = (
    'first_name', 'middle_name', 'last_name',
    'current_class_id', 'section_id', 'roll_no', 'phone',
)


class Command(BaseCommand):
    help = 'Merge student rows that are duplicates of the same pupil.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--execute', action='store_true',
            help='Perform the merge. Without it nothing is changed.',
        )
        parser.add_argument(
            '--collapse-guardians', action='store_true',
            help='Only reduce each pupil to one guardian per relation '
                 '(father, mother, ...). Idempotent; runs without --execute.',
        )

    def handle(self, *args, **options):
        execute = options['execute']

        if options['collapse_guardians']:
            self.collapse_all_guardians()
            return

        groups = list(
            Student.objects.values(*GROUP_FIELDS)
            .annotate(c=Count('id'))
            .filter(c__gt=1)
            .order_by(*GROUP_FIELDS)
        )
        if not groups:
            self.stdout.write(self.style.SUCCESS('No duplicate students found.'))
            return

        plan = [self.build_plan({k: v for k, v in g.items() if k in GROUP_FIELDS})
                for g in groups]
        rows_before = Student.objects.count()
        invoices_before = Invoice.objects.count()

        for step in plan:
            self.report(step)

        if not execute:
            self.stdout.write(self.style.WARNING('\nDRY RUN - nothing was changed. '
                                                 'Re-run with --execute to apply.'))
            return

        with transaction.atomic():
            self.apply_all(plan)

        self.stdout.write(self.style.SUCCESS(
            f'\nMerged {sum(len(s["dups"]) for s in plan)} duplicate students '
            f'into {len(plan)} rows: {rows_before} -> {Student.objects.count()} students, '
            f'{invoices_before} -> {Invoice.objects.count()} invoices.'
        ))
        self.validate()

    # ---------------------------------------------------------------- plan

    def build_plan(self, group):
        rows = list(Student.objects.filter(**group).order_by('id'))

        # The oldest copy is the canonical one: it holds the first admission
        # number issued for this pupil and, where the demo data attached a
        # documented login (`student1`), that login too.  Everything the
        # younger copies own - payments, invoices, attendance - is moved onto
        # it below rather than chosen between here, so keeping the oldest row
        # never costs any history.
        survivor, dups = rows[0], rows[1:]

        invoices = self.plan_invoices(survivor, dups)
        return {
            'group': group,
            'survivor': survivor,
            'dups': dups,
            'invoices': invoices,
            'users': [d.user_id for d in dups if d.user_id],
        }

    def plan_invoices(self, survivor, dups):
        """Decide per copy-invoice: move it across, or drop the duplicate charge."""
        # Days the survivor already bills. A second invoice for the same day
        # is the same charge raised again, not new information.
        billed = set(
            Invoice.objects.filter(student=survivor)
            .values_list('issue_date', flat=True)
        )
        plan = []
        for dup in dups:
            for inv in Invoice.objects.filter(student=dup).order_by('id'):
                protected = inv.payment_items.exists() or (inv.amount_paid or 0) > 0
                if protected or inv.issue_date not in billed:
                    plan.append((inv, 'move'))
                    billed.add(inv.issue_date)
                else:
                    plan.append((inv, 'drop'))
        return plan

    def report(self, step):
        survivor, dups = step['survivor'], step['dups']
        name = survivor.full_name
        self.stdout.write(
            f"\n{name}  ({survivor.current_class.name if survivor.current_class else '?'}"
            f"{survivor.section.name if survivor.section else ''}, roll {survivor.roll_no or '-'})"
        )
        self.stdout.write(
            f"  keep  {survivor.admission_no} (id {survivor.id})"
            + (' + login' if survivor.user_id else '')
        )
        for dup in dups:
            self.stdout.write(f"  merge {dup.admission_no} (id {dup.id})")
        moves = [i for i, a in step['invoices'] if a == 'move']
        drops = [i for i, a in step['invoices'] if a == 'drop']
        if moves:
            self.stdout.write('  invoices moved : '
                              + ', '.join(i.invoice_no for i in moves))
        if drops:
            self.stdout.write('  invoices dropped: '
                              + ', '.join(i.invoice_no for i in drops))

    # -------------------------------------------------------------- execute

    def apply_all(self, plan):
        """Move every copy's history onto its survivor, in bulk.

        The obvious implementation - one `save()` per moved row - costs a
        database round trip each, and there are ~2,800 such rows spread over
        thirty-odd tables, so against a remote database the merge never
        finished.  Each model is repointed by a single UPDATE instead.
        """
        mapping = {}      # duplicate id -> surviving id
        moves = {}        # surviving id -> [invoice ids to move]
        drops = []        # (invoice id, surviving id) of repeated charges
        users = []
        for step in plan:
            survivor = step['survivor']
            for dup in step['dups']:
                mapping[dup.id] = survivor.id
            for inv, action in step['invoices']:
                if action == 'move':
                    moves.setdefault(survivor.id, []).append(inv.pk)
                else:
                    drops.append((inv.pk, survivor.id))
            users += [u for u in step['users'] if u != survivor.user_id]

        self.repoint_invoices(moves, drops)
        for model in self.student_scoped_models():
            self.repoint(model, mapping)

        # Every copy came with its own father and mother, so the survivor
        # would otherwise show eight parents.
        self.collapse_guardians(sorted(set(mapping.values())))

        # Each copy had its own student login; the pupil keeps the survivor's
        # and the rest are removed with the rows they belonged to.
        Student.objects.filter(id__in=list(mapping)).delete()
        self.drop_users(users)

    def repoint_invoices(self, moves, drops):
        """Move the invoices that carry history; drop the repeated charges."""
        for survivor_id, ids in moves.items():
            Invoice.objects.filter(pk__in=ids).update(student_id=survivor_id)

        if not drops:
            return
        try:
            with transaction.atomic():
                Invoice.objects.filter(pk__in=[i for i, _ in drops]).delete()
        except IntegrityError:
            # Something still points at one of them (a refund, a ledger row);
            # keep that history rather than lose it, and move it across.
            for inv_id, survivor_id in drops:
                try:
                    with transaction.atomic():
                        Invoice.objects.filter(pk=inv_id).delete()
                except IntegrityError:
                    Invoice.objects.filter(pk=inv_id).update(student_id=survivor_id)

    def drop_users(self, user_ids):
        """Remove the logins that belonged to the merged-away copies."""
        from apps.accounts.models import User

        if not user_ids:
            return
        orphans = User.objects.filter(id__in=user_ids, student__isnull=True)
        try:
            with transaction.atomic():
                orphans.delete()
        except IntegrityError:
            # Something still references some of these accounts; keep those,
            # but they can no longer sign in as a pupil who is gone.
            for user in User.objects.filter(id__in=user_ids, student__isnull=True):
                try:
                    with transaction.atomic():
                        user.delete()
                except IntegrityError:
                    user.is_active = False
                    user.save(update_fields=['is_active'])

    def collapse_guardians(self, student_ids):
        """Leave one guardian per relation for each of these pupils.

        Every merged copy arrived with its own father and mother, so without
        this a survivor would show eight parents.  The earliest row of a
        relation is the one that belonged to the pupil's own record; the
        rest came from the copies.  One statement, whatever the row count.
        """
        from apps.students.models import Guardian

        if not student_ids:
            return 0
        table = connection.ops.quote_name(Guardian._meta.db_table)
        pk = connection.ops.quote_name(Guardian._meta.pk.column)
        student_col = connection.ops.quote_name(
            Guardian._meta.get_field('student').column
        )
        relation_col = connection.ops.quote_name(
            Guardian._meta.get_field('relation').column
        )
        # An empty relation counts as its own bucket, the way the Python
        # version treated `(relation or '').strip() or 'Guardian'`.
        bucket = f"COALESCE(NULLIF(BTRIM({relation_col}), ''), 'Guardian')"
        marks = ', '.join(['%s'] * len(student_ids))
        sql = (
            f'DELETE FROM {table} WHERE {pk} IN ('
            f'SELECT {pk} FROM ('
            f'SELECT {pk}, row_number() OVER ('
            f'PARTITION BY {student_col}, {bucket} ORDER BY {pk}) AS rn '
            f'FROM {table} WHERE {student_col} IN ({marks})'
            f') ranked WHERE rn > 1)'
        )
        with connection.cursor() as cursor:
            cursor.execute(sql, list(student_ids))
            return cursor.rowcount

    def collapse_all_guardians(self):
        students = Student.objects.annotate(n=Count('guardians')).filter(n__gt=1)
        ids = list(students.values_list('id', flat=True))
        removed = self.collapse_guardians(ids)
        self.stdout.write(self.style.SUCCESS(
            f'Collapsed guardians on {len(ids)} pupils ({removed} removed).'
        ))

    def student_scoped_models(self):
        """Every model holding a forward `student` FK, invoices excluded."""
        from django.apps import apps

        models = []
        for model in apps.get_models():
            if model is Student or model is Invoice:
                continue
            try:
                field = model._meta.get_field('student')
            except Exception:
                continue
            if not (field.concrete and (field.many_to_one or field.one_to_one)):
                continue
            models.append(model)
        return models

    def repoint(self, model, mapping):
        """Point every copy's rows at its survivor, one statement per model.

        A single UPDATE cannot dodge a unique constraint the way a per-row
        save could, so the rows the survivor already owns - the same
        attendance day, the same mark for the same exam and subject - are
        deleted first.
        """
        dup_ids = list(mapping)
        survivor_ids = sorted(set(mapping.values()))

        try:
            self.drop_conflicting_rows(model, dup_ids, survivor_ids, mapping)
        except UnsupportedCondition:
            # A constraint condition this cannot evaluate: fall back to the
            # per-row path, which lets the database decide.
            self.repoint_rowwise(model, dup_ids, mapping)
            return

        table = connection.ops.quote_name(model._meta.db_table)
        student_col = connection.ops.quote_name(
            model._meta.get_field('student').column
        )
        pairs = sorted(mapping.items())
        cases = ' '.join('WHEN %s THEN %s' for _ in pairs)
        params = [v for pair in pairs for v in pair] + dup_ids
        sql = (
            f'UPDATE {table} SET {student_col} = CASE {student_col} {cases} '
            f'ELSE {student_col} END WHERE {student_col} IN '
            f'({", ".join(["%s"] * len(dup_ids))})'
        )
        try:
            with transaction.atomic():
                with connection.cursor() as cursor:
                    cursor.execute(sql, params)
        except IntegrityError:
            # Some constraint was not visible in the model metadata; let the
            # database arbitrate row by row, as this used to.
            self.repoint_rowwise(model, dup_ids, mapping)

    def repoint_rowwise(self, model, dup_ids, mapping):
        for obj in model.objects.filter(student_id__in=dup_ids):
            obj.student_id = mapping[obj.student_id]
            try:
                with transaction.atomic():
                    obj.save(update_fields=['student'])
            except IntegrityError:
                obj.delete()

    def drop_conflicting_rows(self, model, dup_ids, survivor_ids, mapping):
        """Delete the copy rows whose unique key the survivor already holds."""
        keys = self.unique_keys(model)
        if not keys:
            return 0

        pk = model._meta.pk.name
        removed = 0
        for columns, condition in keys:
            if condition is None:
                condition = []
            names = list(dict.fromkeys(list(columns) + [f for f, _ in condition]))
            dup_rows = list(
                model.objects.filter(student_id__in=dup_ids)
                .values(pk, 'student', *names)
            )
            if not dup_rows:
                continue
            survivor_rows = list(
                model.objects.filter(student_id__in=survivor_ids)
                .values('student', *names)
            )

            def eligible(row):
                # NULLs never collide under a unique rule, and a partial
                # constraint only covers rows its condition holds for.
                if any(row[c] is None for c in columns):
                    return False
                return all(row[f] == v for f, v in condition)

            owned = set()
            for row in survivor_rows:
                if eligible(row):
                    owned.add((row['student'], tuple(row[c] for c in columns)))

            doomed, seen = [], set()
            for row in sorted(dup_rows, key=lambda r: r[pk]):
                if not eligible(row):
                    continue
                key = (mapping[row['student']], tuple(row[c] for c in columns))
                if key in owned or key in seen:
                    doomed.append(row[pk])
                else:
                    seen.add(key)
            if doomed:
                model.objects.filter(pk__in=doomed).delete()
                removed += len(doomed)
        return removed

    def unique_keys(self, model):
        """`(columns, condition)` per unique rule on `model` naming `student`.

        Raises UnsupportedCondition for a condition shape this cannot
        evaluate in Python, so the caller can fall back to row-at-a-time.
        """
        keys = []
        if model._meta.get_field('student').unique:
            keys.append(((), None))
        for together in (model._meta.unique_together or ()):
            if 'student' in together:
                keys.append((tuple(f for f in together if f != 'student'), None))
        for constraint in getattr(model._meta, 'constraints', []):
            fields = tuple(getattr(constraint, 'fields', ()) or ())
            if 'student' not in fields:
                continue
            condition = self.parse_condition(
                model, getattr(constraint, 'condition', None)
            )
            if condition is UnsupportedCondition:
                raise UnsupportedCondition(model._meta.label)
            keys.append((tuple(f for f in fields if f != 'student'), condition))
        return keys

    @staticmethod
    def parse_condition(model, condition):
        """Flatten a partial-constraint Q into `[(field, value), ...]`."""
        if condition is None:
            return []
        if condition.negated or condition.connector != 'AND':
            return UnsupportedCondition
        pairs = []
        for child in condition.children:
            if not (isinstance(child, tuple) and len(child) == 2
                    and isinstance(child[0], str)):
                return UnsupportedCondition
            try:
                model._meta.get_field(child[0])
            except Exception:
                return UnsupportedCondition
            pairs.append(child)
        return pairs

    # ------------------------------------------------------------ validation

    def validate(self):
        left = list(
            Student.objects.values(*GROUP_FIELDS)
            .annotate(c=Count('id')).filter(c__gt=1)
        )
        if left:
            self.stdout.write(self.style.ERROR(
                f'{len(left)} duplicate groups still present.'
            ))
        else:
            self.stdout.write(self.style.SUCCESS('No duplicate students remain.'))

        orphan_invoices = Invoice.objects.filter(student__isnull=True).count()
        if orphan_invoices:
            self.stdout.write(self.style.ERROR(
                f'{orphan_invoices} invoices lost their student.'
            ))
        payments = Payment.objects.filter(student__isnull=True).count()
        if payments:
            self.stdout.write(self.style.WARNING(
                f'{payments} payments now have no student.'
            ))
