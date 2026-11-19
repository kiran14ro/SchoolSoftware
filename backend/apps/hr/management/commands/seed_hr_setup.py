"""Seed the Staff Management setup tables with sensible defaults.

Idempotent - safe to run again. Existing rows are left untouched.
"""
from django.core.management.base import BaseCommand

from apps.hr.models import (
    StaffType, EmploymentType, Shift, StaffDocumentType, TrainingType,
    PerformanceCriterion, ContractType, ExitType, Department, HRSetting,
)

STAFF_TYPES = [
    ('Principal', 'PRINCIPAL', 'Teaching'),
    ('Vice Principal', 'VP', 'Teaching'),
    ('Academic Coordinator', 'COORD', 'Teaching'),
    ('Class Teacher', 'CLASSTCH', 'Teaching'),
    ('Subject Teacher', 'SUBJTCH', 'Teaching'),
    ('Montessori Teacher', 'MONTESSORI', 'Teaching'),
    ('Primary Teacher', 'PRIMARY', 'Teaching'),
    ('Secondary Teacher', 'SECONDARY', 'Teaching'),
    ('Accountant', 'ACCT', 'Non-Teaching'),
    ('Receptionist', 'RECEPTION', 'Non-Teaching'),
    ('Librarian', 'LIB', 'Non-Teaching'),
    ('Lab Assistant', 'LAB', 'Non-Teaching'),
    ('Office Assistant', 'OFFICE', 'Non-Teaching'),
    ('Driver', 'DRIVER', 'Non-Teaching'),
    ('Security Guard', 'SECURITY', 'Non-Teaching'),
    ('Helper', 'HELPER', 'Non-Teaching'),
    ('Cleaner', 'CLEANER', 'Non-Teaching'),
    ('IT Staff', 'IT', 'Non-Teaching'),
]

EMPLOYMENT_TYPES = [
    ('Permanent', 'PERM', True, False, 'Permanent employee with full benefits'),
    ('Probation', 'PROB', True, False, 'Under evaluation period'),
    ('Contract', 'CONTRACT', True, True, 'Fixed-term contract'),
    ('Part-Time', 'PART', True, False, 'Part working hours'),
    ('Full-Time', 'FULL', True, False, 'Full working hours'),
    ('Temporary', 'TEMP', True, False, 'Temporary appointment'),
    ('Visiting', 'VISIT', False, False, 'Visiting faculty'),
]

SHIFTS = [
    ('Morning', 'MORN', '06:00:00', '14:00:00', 15, 240),
    ('Day', 'DAY', '08:00:00', '16:00:00', 15, 240),
    ('Evening', 'EVEN', '14:00:00', '22:00:00', 15, 240),
    ('Night', 'NIGHT', '22:00:00', '06:00:00', 20, 210),
]

DOCUMENT_TYPES = [
    ('Citizenship', 'CITIZEN', True, False, 'Citizenship certificate'),
    ('Passport', 'PASSPORT', True, False, 'Passport'),
    ('Academic Certificate', 'ACADEMIC', False, False, 'Degree or certificate'),
    ('Teaching License', 'LICENSE', True, False, 'Teaching licence'),
    ('Training Certificate', 'TRAINCERT', True, False, 'Training completion'),
    ('Appointment Letter', 'APPOINT', False, False, 'Appointment letter'),
    ('Contract', 'CONTRACTDOC', True, False, 'Employment contract'),
    ('Experience Letter', 'EXPERIENCE', False, False, 'Experience letter'),
    ('PAN', 'PAN', False, True, 'PAN card - tax sensitive'),
    ('Bank Document', 'BANKDOC', False, True, 'Bank passbook or letter - sensitive'),
    ('Medical Document', 'MEDICAL', True, True, 'Medical record - sensitive'),
    ('Other', 'OTHER', False, False, 'Any other document'),
]

TRAINING_TYPES = [
    ('Teaching Training', 'TTRAIN'),
    ('Professional Development', 'PROFDEV'),
    ('Safety / First Aid', 'SAFETY'),
    ('Leadership', 'LEAD'),
    ('Technical / IT', 'TECH'),
    ('Subject Workshop', 'WORKSHOP'),
]

PERFORMANCE_CRITERIA = [
    ('Attendance', 'ATTENDANCE', 15, 10, 'All', 'Regularity and punctuality'),
    ('Punctuality', 'PUNCTUALITY', 10, 10, 'All', 'Arriving on time'),
    ('Teaching Performance', 'TEACHING', 20, 10, 'Teaching', 'Quality of instruction'),
    ('Classroom Management', 'CLASSROOM', 15, 10, 'Teaching', 'Discipline and order'),
    ('Student Engagement', 'ENGAGEMENT', 10, 10, 'Teaching', 'Student participation'),
    ('Academic Result', 'RESULT', 10, 10, 'Teaching', 'Student outcomes'),
    ('Teamwork', 'TEAMWORK', 10, 10, 'All', 'Collaboration with colleagues'),
    ('Communication', 'COMMUNICATION', 10, 10, 'All', 'Clarity and courtesy'),
    ('Professional Development', 'PROFDEV', 10, 10, 'All', 'Growth and learning'),
    ('Discipline', 'DISCIPLINE', 10, 10, 'All', 'Adherence to rules'),
]

CONTRACT_TYPES = [
    ('Annual', 'ANNUAL', 12, 'Renewed yearly'),
    ('Six Monthly', 'HALF', 6, 'Renewed twice a year'),
    ('Term Based', 'TERM', 4, 'Per academic term'),
    ('Visiting', 'VISITING', 1, 'Short-term visiting'),
]

EXIT_TYPES = [
    ('Resignation', 'RESIGN', False, 'Voluntary resignation'),
    ('Retirement', 'RETIRE', True, 'Retirement at age'),
    ('Contract Expired', 'CONTRACTEXP', False, 'Contract reached its end date'),
    ('Termination', 'TERMINATE', True, 'Employer terminated'),
    ('Transfer', 'TRANSFEROUT', False, 'Transferred to another institution'),
    ('Other', 'OTHER', False, 'Any other reason'),
]

DEPARTMENTS = [
    ('Administration', 'ADMIN', 'School administration and management'),
    ('Academic', 'ACAD', 'Curriculum and teaching coordination'),
    ('Finance', 'FIN', 'Accounts and payroll'),
    ('Examination', 'EXAM', 'Exams and evaluation'),
    ('Library', 'LIB', 'Library services'),
    ('IT', 'IT', 'Information technology support'),
    ('Transport', 'TRANS', 'Transport services'),
    ('Hostel', 'HOSTEL', 'Hostel management'),
    ('Security', 'SEC', 'Security services'),
    ('Maintenance', 'MAINT', 'Maintenance and support'),
]


class Command(BaseCommand):
    help = 'Seed Staff Management setup tables (idempotent)'

    def handle(self, *args, **options):
        created = 0

        for name, code, cat in STAFF_TYPES:
            _, n = StaffType.objects.get_or_create(
                code=code, defaults={'name': name, 'category': cat})
            created += n
        self.stdout.write(f'StaffType: {StaffType.objects.count()} total')

        for name, code, paid, contractual, desc in EMPLOYMENT_TYPES:
            _, n = EmploymentType.objects.get_or_create(
                code=code, defaults={'name': name, 'is_paid': paid,
                                     'is_contractual': contractual, 'description': desc})
            created += n
        self.stdout.write(f'EmploymentType: {EmploymentType.objects.count()} total')

        from datetime import time as dtime
        for name, code, s, e, late, half in SHIFTS:
            _, n = Shift.objects.get_or_create(
                code=code, defaults={'name': name,
                                     'start_time': dtime(*map(int, s.split(':'))),
                                     'end_time': dtime(*map(int, e.split(':'))),
                                     'late_after_minutes': late, 'half_day_minutes': half})
            created += n
        self.stdout.write(f'Shift: {Shift.objects.count()} total')

        for name, code, exp, sens, desc in DOCUMENT_TYPES:
            _, n = StaffDocumentType.objects.get_or_create(
                code=code, defaults={'name': name, 'has_expiry': exp,
                                     'is_sensitive': sens, 'description': desc})
            created += n
        self.stdout.write(f'StaffDocumentType: {StaffDocumentType.objects.count()} total')

        for name, code in TRAINING_TYPES:
            _, n = TrainingType.objects.get_or_create(code=code, defaults={'name': name})
            created += n
        self.stdout.write(f'TrainingType: {TrainingType.objects.count()} total')

        from decimal import Decimal
        for name, code, w, ms, applies, desc in PERFORMANCE_CRITERIA:
            _, n = PerformanceCriterion.objects.get_or_create(
                code=code, defaults={'name': name, 'weight': Decimal(str(w)),
                                     'max_score': Decimal(str(ms)),
                                     'applies_to': applies, 'description': desc})
            created += n
        self.stdout.write(f'PerformanceCriterion: {PerformanceCriterion.objects.count()} total')

        for name, code, months, desc in CONTRACT_TYPES:
            _, n = ContractType.objects.get_or_create(
                code=code, defaults={'name': name, 'duration_months': months, 'description': desc})
            created += n
        self.stdout.write(f'ContractType: {ContractType.objects.count()} total')

        for name, code, clear, desc in EXIT_TYPES:
            _, n = ExitType.objects.get_or_create(
                code=code, defaults={'name': name, 'requires_clearance': clear, 'description': desc})
            created += n
        self.stdout.write(f'ExitType: {ExitType.objects.count()} total')

        for name, code, desc in DEPARTMENTS:
            # Departments predate this module and are matched by name so an
            # existing school setup is never duplicated.
            dept, n = Department.objects.get_or_create(
                name=name, defaults={'code': code, 'description': desc})
            if not n and not dept.description and desc:
                dept.description = desc
                dept.save(update_fields=['description'])
            created += n
        self.stdout.write(f'Department: {Department.objects.count()} total')

        HRSetting.load()
        self.stdout.write('HR settings ready')

        self.stdout.write(self.style.SUCCESS(f'Seeded staff setup (created {created} new rows).'))
