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
from django.db import IntegrityError, transaction
from django.db.models import Count

from apps.fees.models import Invoice
from apps.payments.models import Payment
from apps.students.models import Student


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
            for step in plan:
                self.apply(step)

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

    def apply(self, step):
        survivor, dups = step['survivor'], step['dups']
        dup_ids = [d.id for d in dups]

        for inv, action in step['invoices']:
            if action == 'move':
                Invoice.objects.filter(pk=inv.pk).update(student=survivor)
            else:
                try:
                    with transaction.atomic():
                        inv.delete()
                except IntegrityError:
                    # Something still points at it (a refund, a ledger row):
                    # keep the history rather than lose it.
                    Invoice.objects.filter(pk=inv.pk).update(student=survivor)

        for model in self.student_scoped_models():
            self.repoint(model, dup_ids, survivor)

        # Every copy came with its own father and mother, so the survivor
        # would otherwise show eight parents.
        self.collapse_guardians(survivor)

        # Each copy had its own student login; the pupil keeps the survivor's
        # and the rest are removed with the rows they belonged to.  A login
        # that something still references is deactivated instead of failing
        # the whole merge.
        orphaned_users = [u for u in step['users'] if u != survivor.user_id]
        Student.objects.filter(id__in=dup_ids).delete()
        self.drop_users(orphaned_users)

    def drop_users(self, user_ids):
        """Remove the logins that belonged to the merged-away copies."""
        from apps.accounts.models import User

        for user in User.objects.filter(id__in=user_ids, student__isnull=True):
            try:
                with transaction.atomic():
                    user.delete()
            except IntegrityError:
                # Something still references this account; keep it, but it can
                # no longer sign in as a pupil who is no longer stored.
                user.is_active = False
                user.save(update_fields=['is_active'])

    def collapse_guardians(self, student):
        """Leave one guardian per relation for a pupil.

        Every merged copy arrived with its own father and mother, so without
        this a pupil shows eight parents.  The earliest row of a relation is
        the one that belonged to the pupil's own record; the rest came from
        the copies.
        """
        seen, removed = set(), 0
        for guardian in student.guardians.order_by('id'):
            relation = (guardian.relation or '').strip() or 'Guardian'
            if relation in seen:
                guardian.delete()
                removed += 1
            else:
                seen.add(relation)
        return removed

    def collapse_all_guardians(self):
        students = Student.objects.annotate(n=Count('guardians')).filter(n__gt=1)
        touched = removed = 0
        for student in students:
            drop = self.collapse_guardians(student)
            if drop:
                touched += 1
                removed += drop
                self.stdout.write(
                    f'  {student.admission_no} {student.first_name} {student.last_name}: '
                    f'-{drop} guardian(s)'
                )
        self.stdout.write(self.style.SUCCESS(
            f'Collapsed guardians on {touched} pupils ({removed} removed).'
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

    def repoint(self, model, dup_ids, survivor):
        for obj in model.objects.filter(student_id__in=dup_ids):
            obj.student_id = survivor.id
            try:
                with transaction.atomic():
                    obj.save(update_fields=['student'])
            except IntegrityError:
                # The survivor already has this exact row - same attendance
                # day, same mark for the same exam and subject. The copy is
                # the redundant one.
                obj.delete()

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
