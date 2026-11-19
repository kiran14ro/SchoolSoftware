from django.core.management.base import BaseCommand
from django.db import transaction
from apps.students.models import Student, AcademicYear, ClassRoom


class Command(BaseCommand):
    help = 'Clean up students so each class in each session has exactly 2 students.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run', action='store_true',
            help='Preview changes without actually deleting',
        )
        parser.add_argument(
            '--execute', action='store_true',
            help='Actually perform the deletion',
        )
        parser.add_argument(
            '--validate', action='store_true',
            help='Validate the current state after cleanup',
        )

    def handle(self, *args, **options):
        dry_run = options['dry_run']
        execute = options['execute']
        validate = options['validate']

        if validate:
            self.validate_state()
            return

        if not dry_run and not execute:
            self.stdout.write(self.style.WARNING('Please specify --dry-run or --execute'))
            return

        sessions = AcademicYear.objects.all().order_by('name')
        classes = ClassRoom.objects.all().order_by('order')

        total_keep = 0
        total_delete = 0
        deletion_plan = []

        for session in sessions:
            session_students = Student.objects.filter(academic_year=session)
            self.stdout.write(f'\nSession: {session.name} (ID={session.id}, is_current={session.is_current})')
            self.stdout.write(f'  Current students: {session_students.count()}')

            for cls in classes:
                class_students = session_students.filter(current_class=cls).order_by('admission_no')
                count = class_students.count()

                if count <= 2:
                    keep = list(class_students)
                    delete = []
                else:
                    keep = list(class_students[:2])
                    delete = list(class_students[2:])

                total_keep += len(keep)
                total_delete += len(delete)

                status = 'OK' if count <= 2 else f'REMOVE {len(delete)}'
                self.stdout.write(f'  {cls.name}: {count} students -> keep {len(keep)} ({status})')

                if delete:
                    deletion_plan.append({
                        'session': session.name,
                        'class': cls.name,
                        'keep': [s.admission_no for s in keep],
                        'delete': [s.admission_no for s in delete],
                        'delete_ids': [s.id for s in delete],
                    })

        self.stdout.write(f'\n{"="*60}')
        self.stdout.write(f'Summary:')
        self.stdout.write(f'  Students to keep: {total_keep}')
        self.stdout.write(f'  Students to delete: {total_delete}')
        self.stdout.write(f'  Sessions: {sessions.count()}')
        self.stdout.write(f'  Classes per session: {classes.count()}')
        self.stdout.write(f'  Expected final total: {total_keep}')
        self.stdout.write(f'{"="*60}')

        if dry_run:
            self.stdout.write(self.style.WARNING('\nDRY RUN - No changes made'))
            if deletion_plan:
                self.stdout.write('\nDeletion plan:')
                for item in deletion_plan:
                    self.stdout.write(f'\n  {item["session"]} / {item["class"]}:')
                    self.stdout.write(f'    Keep: {", ".join(item["keep"])}')
                    self.stdout.write(f'    Delete: {", ".join(item["delete"])}')
            return

        if execute:
            self.stdout.write(self.style.WARNING('\nExecuting cleanup...'))
            deleted_count = 0
            with transaction.atomic():
                for item in deletion_plan:
                    ids = item['delete_ids']
                    students_to_delete = Student.objects.filter(id__in=ids)

                    # Step 1: Delete dependent records that use PROTECT
                    from apps.payments.models import PaymentItem
                    from apps.fees.models import Invoice

                    # Get invoices for these students
                    invoice_ids = Invoice.objects.filter(
                        student_id__in=ids
                    ).values_list('id', flat=True)

                    # Delete PaymentItems that reference these invoices (PROTECT)
                    payment_items_deleted = PaymentItem.objects.filter(
                        invoice_id__in=invoice_ids
                    ).delete()

                    # Now delete students (CASCADE will handle Invoice and other deps)
                    count = students_to_delete.delete()[0]
                    deleted_count += count
                    self.stdout.write(f'  Deleted {count} students from {item["session"]}/{item["class"]}')

            self.stdout.write(self.style.SUCCESS(f'\nCleanup complete. Deleted {deleted_count} students.'))
            self.validate_state()

    def validate_state(self):
        self.stdout.write(f'\n{"="*60}')
        self.stdout.write('VALIDATION REPORT')
        self.stdout.write(f'{"="*60}')

        sessions = AcademicYear.objects.all().order_by('name')
        classes = ClassRoom.objects.all().order_by('order')
        all_ok = True

        for session in sessions:
            self.stdout.write(f'\nSession: {session.name} (is_current={session.is_current})')
            session_students = Student.objects.filter(academic_year=session)

            for cls in classes:
                count = session_students.filter(current_class=cls).count()
                status = 'OK' if count == 2 else 'FAIL'
                if count != 2:
                    all_ok = False
                self.stdout.write(f'  {cls.name}: {count} students [{status}]')

        # Cross-session duplicate check
        self.stdout.write(f'\n{"="*60}')
        self.stdout.write('CROSS-SESSION DUPLICATE CHECK')
        self.stdout.write(f'{"="*60}')

        from django.db.models import Count
        duplicates = Student.objects.values('admission_no').annotate(cnt=Count('id')).filter(cnt__gt=1)
        if duplicates.exists():
            all_ok = False
            for d in duplicates:
                self.stdout.write(f'  DUPLICATE: {d["admission_no"]} appears {d["cnt"]} times')
        else:
            self.stdout.write('  No duplicates found')

        # Total counts
        total = Student.objects.count()
        self.stdout.write(f'\n{"="*60}')
        self.stdout.write(f'TOTAL STUDENTS: {total}')
        expected = 0
        for session in sessions:
            for cls in classes:
                count = Student.objects.filter(academic_year=session, current_class=cls).count()
                if count <= 2:
                    expected += count
                else:
                    expected += 2
        self.stdout.write(f'Expected: {expected}')
        self.stdout.write(f'{"="*60}')

        if all_ok:
            self.stdout.write(self.style.SUCCESS('\nALL CHECKS PASSED'))
        else:
            self.stdout.write(self.style.ERROR('\nSOME CHECKS FAILED'))
