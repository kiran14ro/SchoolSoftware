"""Seed the seven Staff Records tabs (Qualifications … Assets) with demo rows.

Every row hangs off an existing Employee, so /staff/records has something to
show for any staff member picked from the dropdown. Idempotent - each model is
only seeded while it is empty, unless --reset is passed.

    manage.py seed_staff_records
    manage.py seed_staff_records --reset
"""
from datetime import timedelta
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.hr.bsdate import bs_today
from apps.hr.models import (
    Asset, AssetAssignment, ContractType, Department, Designation, Employee,
    EmployeeContract, EmployeeDocument, EmployeeQualification, EmployeeTraining,
    EmployeeTransfer, PerformanceCriterion, PerformanceEvaluation, StaffDocumentType,
    TrainingType,
)
from apps.students.models import AcademicYear


def bs_str(ad_date):
    y, m, d = bs_today(ad_date)
    return f"{y}-{m:02d}-{d:02d}"


# (qualification, board, institution, major subject, division / GPA)
QUALIFICATIONS = [
    ('Secondary Education Examination (SLC)', 'National Examination Board', 'Janakpur Zone School', '', 'First Division'),
    ('Higher Secondary (+2)', 'National Examination Board', 'Sagarmata Secondary School', 'Science', 'First Division'),
    ('Bachelor of Education (B.Ed)', 'Tribhuvan University', 'Shanker Dev Campus', 'Education', 'First Division'),
    ('Bachelor of Science (B.Sc)', 'Tribhuvan University', 'Amrit Campus', 'Mathematics', 'Second Division'),
    ('Master of Education (M.Ed)', 'Kathmandu University', 'School of Education', 'Education', 'GPA 3.6'),
    ('Bachelor of Business Studies (BBS)', 'Tribhuvan University', 'Chitwan Campus', 'Management', 'First Division'),
    ('Bachelor of Arts (B.A.)', 'Purbanchal University', 'Mahendra Multiple Campus', 'Nepali', 'Second Division'),
    ('Master of Science (M.Sc)', 'Pokhara University', 'Institute of Engineering', 'Physics', 'GPA 3.8'),
]

# (name, organizer, trainer, location, training_type_code, hours)
TRAININGS = [
    ('ICT Integration in Teaching-Learning', 'NCED', 'Er. S. Shrestha', 'Kathmandu', 'TECH', 18),
    ('Child-Friendly Classroom Management', 'DEO Kavrepalanchok', 'M. Gurung', 'Banepa', 'TTRAIN', 12),
    ('CPR & Basic First Aid', 'Nepal Red Cross', 'Dr. R. Thapa', 'Kavrepalanchok', 'SAFETY', 8),
    ('NEB Curriculum Orientation Workshop', 'National Examinations Board', 'Curriculum Officer', 'Lalitpur', 'WORKSHOP', 16),
    ('Positive Discipline & Classroom Leadership', 'School Management', 'Principal Office', 'School Campus', 'LEAD', 6),
    ('Digital Record Keeping with Excel', 'School Management', 'IT Section', 'Computer Lab', 'TECH', 10),
    ('Inclusive Education Orientation', 'Campus Chief', 'Inclusion Coordinator', 'School Campus', 'PROFDEV', 8),
    ('Subject-wise Performance Analysis', 'DEO Kavrepalanchok', 'Subject Expert', 'Banepa', 'WORKSHOP', 12),
]

RECOMMENDATIONS = [
    'Continue the excellent work; mentor junior teachers as well.',
    'Focus on result improvement in the weaker subjects.',
    'Well balanced performance across all criteria.',
    'Strengthen parent communication and follow-up.',
]

TRANSFER_REASONS = [
    'Promoted on the basis of annual performance review.',
    'Transferred as per the school\u2019s academic requirement.',
    'Redistribution of workload inside the department.',
    'Revised remuneration as per the new pay scale.',
    'Designation updated after completing the probation period.',
]

# (name, asset_code, category, description)
ASSETS = [
    ('Dell Latitude 5420 Laptop', 'LPT-001', 'Laptop', 'Staff laptop with charger bag'),
    ('HP ProBook 440 G9', 'LPT-002', 'Laptop', 'Office accounting laptop'),
    ('Samsung Galaxy A54', 'MOB-001', 'Mobile', 'School contact mobile'),
    ('Nokia 105 Feature Phone', 'MOB-002', 'Mobile', 'Front office phone'),
    ('Epson Printer L3210', 'PRT-001', 'Printer', 'Office document printer'),
    ('Epson Projector EB-X06', 'PRJ-001', 'Projector', 'Classroom projector with remote'),
    ('Staff ID Card - Batch A', 'IDC-001', 'ID Card', 'Photo ID card set'),
    ('Staff ID Card - Batch B', 'IDC-002', 'ID Card', 'Photo ID card set'),
    ('Office Key - Admin Room', 'KEY-001', 'Keys', 'Master key ring'),
    ('Server UPS 3KVA', 'UPS-001', 'UPS', 'Backup for the server rack'),
    ('CCTV DVR 8 Channel', 'CCTV-001', 'Security', 'Campus surveillance recorder'),
    ('Wi-Fi Router TP-Link', 'NET-001', 'Network', 'Staff room access point'),
    ('Generator Key Set', 'KEY-002', 'Keys', 'Backups generator keys'),
    ('Lab Microscope YX-100', 'LAB-001', 'Lab', 'Science lab optical microscope'),
    ('Samsung Tablet Tab A9', 'TAB-001', 'Tablet', 'Interactive class tablet'),
    ('Ergonomic Staff Chair', 'CHR-001', 'Furniture', 'Mesh back office chair'),
    ('Desktop Computer i5', 'DST-001', 'Desktop', 'Front office desktop'),
    ('Desktop Computer i5 (Lab)', 'DST-002', 'Desktop', 'Computer lab workstation'),
    ('Webcam Logitech C270', 'CAM-001', 'Accessories', 'Webcam for online classes'),
    ('Biometric Attendance Unit', 'ATT-001', 'Attendance', 'Fingerprint scanner at the gate'),
    ('Staff ID Card - Batch C', 'IDC-003', 'ID Card', 'Photo ID card set'),
    ('Safety Helmet', 'SAF-001', 'Safety', 'Maintenance crew helmet'),
    ('Library Barcode Scanner', 'BAR-001', 'Accessories', 'Handheld book scanner'),
    ('Wireless Mouse', 'ACC-001', 'Accessories', 'Spare USB wireless mouse'),
]


class Command(BaseCommand):
    help = 'Seed staff records (qualifications, documents, trainings, performances, contracts, transfers, assets).'

    def add_arguments(self, parser):
        parser.add_argument('--reset', action='store_true',
                            help='Delete previously seeded rows for these models first.')

    def handle(self, *args, **options):
        reset = options['reset']
        today = timezone.localdate()

        employees = list(Employee.objects.all())
        if not employees:
            self.stdout.write(self.style.WARNING('No employees found - run seed_teachers/seed_full_demo first.'))
            return

        if reset:
            for model in (EmployeeQualification, EmployeeDocument, EmployeeTraining,
                          PerformanceEvaluation, EmployeeContract, EmployeeTransfer,
                          AssetAssignment, Asset):
                n = model.objects.count()
                model.objects.all().delete()
                if n:
                    self.stdout.write(f'  reset {model._meta.model_name}: {n} rows removed')

        summary = {}
        summary['qualifications'] = self.seed_qualifications(employees)
        summary['documents'] = self.seed_documents(employees, today)
        summary['trainings'] = self.seed_trainings(employees, today)
        summary['performances'] = self.seed_performances(employees, today)
        summary['contracts'] = self.seed_contracts(employees, today)
        summary['transfers'] = self.seed_transfers(employees, today)
        assets, assignments = self.seed_assets(employees, today)
        summary['assets'] = assets
        summary['assignments'] = assignments

        self.stdout.write(self.style.SUCCESS('\nStaff records seeded:'))
        for k, v in summary.items():
            self.stdout.write(f'  {k:16} {v}')

    # ------------------------------------------------------------------ helpers

    @staticmethod
    def _skip(model):
        return model.objects.exists()

    # ----------------------------------------------------------- qualifications

    def seed_qualifications(self, employees):
        if self._skip(EmployeeQualification):
            self.stdout.write('  qualifications: already populated, skipped')
            return 0
        made = 0
        for i, emp in enumerate(employees):
            for j in (0, 1):
                q, board, inst, subject, division = QUALIFICATIONS[(i * 2 + j) % len(QUALIFICATIONS)]
                year = str(2068 + ((i * 2 + j * 5) % 15))
                EmployeeQualification.objects.create(
                    employee=emp, qualification=q, board_university=board,
                    institution=inst, major_subject=subject, passed_year=year,
                    division_gpa=division, certificate_no=f'CERT-{year}-{i * 2 + j:04d}',
                    remarks='Seeded demo record' if j else '',
                )
                made += 1
        return made

    # --------------------------------------------------------------- documents

    def seed_documents(self, employees, today):
        if self._skip(EmployeeDocument):
            self.stdout.write('  documents: already populated, skipped')
            return 0
        types = {t.code: t for t in StaffDocumentType.objects.all()}
        if not types:
            self.stdout.write('  documents: no StaffDocumentType rows, skipped')
            return 0

        # Second document per employee rotates over the common office papers.
        seconds = ['LICENSE', 'PAN', 'APPOINT', 'EXPERIENCE', 'MEDICAL',
                   'TRAINCERT', 'BANKDOC', 'CONTRACTDOC', 'ACADEMIC', 'OTHER']
        authorities = [
            'District Administration Office', 'Inland Revenue Department',
            'National Examinations Board', 'School Office',
            'Department of Passport', 'Ministry of Education',
        ]
        numbers = {
            'CITIZEN': lambda i: f'{12 + i % 80}-{34 + i % 60}-{56 + i % 40}-{1000 + i:04d}',
            'PASSPORT': lambda i: f'NP{100000 + i * 7:06d}',
            'PAN': lambda i: f'60{(1000000 + i * 137):07d}',
            'LICENSE': lambda i: f'LIC-{2075 + i % 8}-{100 + i:03d}',
            'TRAINCERT': lambda i: f'TC-{2080 + i % 4}-{200 + i:03d}',
            'ACADEMIC': lambda i: f'TU-{2070 + i % 10}-{300 + i:04d}',
            'BANKDOC': lambda i: f'BP-{i + 1:05d}',
        }

        def expiry_for(i, slot, has_expiry):
            if not has_expiry:
                return None
            k = (i + slot) % 6
            if k == 0:
                return today - timedelta(days=15 + i % 40)          # already expired
            if k == 1:
                return today + timedelta(days=2 + (i * 5 + slot) % 26)  # expires within 30d
            return today + timedelta(days=300 + (i * 37 + slot * 60) % 900)

        made = 0
        for i, emp in enumerate(employees):
            picks = [types.get('CITIZEN'), types.get(seconds[i % len(seconds)])]
            for slot, dtype in enumerate(p for p in picks if p):
                expiry = expiry_for(i, slot, dtype.has_expiry)
                issue = today - timedelta(days=200 + i * 15 + slot * 120)
                if expiry and expiry < issue:
                    issue = expiry - timedelta(days=400)
                num_fn = numbers.get(dtype.code, lambda i, c=dtype.code: f'{c}-{i + 1:04d}')
                EmployeeDocument.objects.create(
                    employee=emp, document_type=dtype, document_number=num_fn(i),
                    issue_date=issue, issue_date_bs=bs_str(issue),
                    expiry_date=expiry, expiry_date_bs=bs_str(expiry) if expiry else '',
                    issuing_authority=authorities[(i + slot) % len(authorities)],
                    remarks='Seeded demo record',
                )
                made += 1
        return made

    # --------------------------------------------------------------- trainings

    def seed_trainings(self, employees, today):
        if self._skip(EmployeeTraining):
            self.stdout.write('  trainings: already populated, skipped')
            return 0
        by_code = {t.code: t for t in TrainingType.objects.all()}
        made = 0
        for i, emp in enumerate(employees):
            picks = [i % len(TRAININGS)]
            if i % 2 == 0:
                picks.append((i + 3) % len(TRAININGS))
            for slot, idx in enumerate(picks):
                name, organizer, trainer, location, code, hours = TRAININGS[idx]
                start = today - timedelta(days=30 + i * 17 + slot * 90)
                end = start + timedelta(days=2 + (i % 4))
                EmployeeTraining.objects.create(
                    employee=emp, training_type=by_code.get(code), name=name,
                    organizer=organizer, trainer=trainer, location=location,
                    start_date=start, end_date=end, duration_hours=Decimal(hours),
                    remarks='Seeded demo record',
                )
                made += 1
        return made

    # ------------------------------------------------------------ performances

    def seed_performances(self, employees, today):
        if self._skip(PerformanceEvaluation):
            self.stdout.write('  performances: already populated, skipped')
            return 0
        criteria = list(PerformanceCriterion.objects.filter(is_active=True))
        if not criteria:
            self.stdout.write('  performances: no PerformanceCriterion rows, skipped')
            return 0
        by_code = {c.code: c for c in criteria}
        year = AcademicYear.objects.filter(is_current=True).first() or AcademicYear.objects.first()

        def overall(scores):
            tw = ts = Decimal('0')
            for code, raw in scores.items():
                c = by_code.get(code)
                if not c:
                    continue
                s = Decimal(str(raw))
                if s > c.max_score:
                    s = c.max_score
                tw += c.weight
                ts += s * c.weight
            return (ts / tw).quantize(Decimal('0.01')) if tw else Decimal('0')

        made = 0
        for i, emp in enumerate(employees):
            periods = ['Term 1'] if i % 3 else ['Term 1', 'Annual Review']
            for slot, label in enumerate(periods):
                scores = {c.code: 6 + ((i + slot * 3 + j) % 5)
                          for j, c in enumerate(criteria)}
                next_review = today + timedelta(days=180 + i * 3 + slot * 90)
                suffix = year.name if year else ''
                PerformanceEvaluation.objects.create(
                    employee=emp, academic_year=year,
                    period=f'{label} {suffix}'.strip(), scores=scores,
                    overall_score=overall(scores), remarks='Seeded demo record',
                    recommendations=RECOMMENDATIONS[(i + slot) % len(RECOMMENDATIONS)],
                    next_evaluation_date=next_review,
                )
                made += 1
        return made

    # --------------------------------------------------------------- contracts

    def seed_contracts(self, employees, today):
        if self._skip(EmployeeContract):
            self.stdout.write('  contracts: already populated, skipped')
            return 0
        ctypes = list(ContractType.objects.filter(is_active=True)) or list(ContractType.objects.all())
        if not ctypes:
            self.stdout.write('  contracts: no ContractType rows, skipped')
            return 0
        bs_year = bs_today(today)[0]
        made = 0
        for i, emp in enumerate(employees):
            ct = ctypes[i % len(ctypes)]
            k = i % 5
            if k == 0:
                end = today + timedelta(days=15)
            elif k == 1:
                end = today + timedelta(days=25)
            elif k == 2:
                end = today + timedelta(days=60)
            elif k == 3:
                end = today - timedelta(days=20)          # already lapsed
            else:
                end = today + timedelta(days=90 + (i * 23) % 400)
            start = end - timedelta(days=ct.duration_months * 30)
            if start < today - timedelta(days=900):
                start = today - timedelta(days=300)
            if start >= end:
                start = end - timedelta(days=30)
            salary = 30000 + (i % 6) * 4200
            EmployeeContract.objects.create(
                employee=emp, contract_type=ct,
                contract_number=f'CON-{bs_year}-{i + 1:03d}',
                start_date=start, start_date_bs=bs_str(start),
                end_date=end, end_date_bs=bs_str(end),
                salary=Decimal(salary),
                terms=f'Monthly salary NPR {salary:,} as per the school\u2019s contract '
                      f'service rule. {ct.name} contract, renewable on mutual agreement.',
                is_renewed=(i % 4 == 0),
            )
            made += 1
        return made

    # --------------------------------------------------------------- transfers

    def seed_transfers(self, employees, today):
        if self._skip(EmployeeTransfer):
            self.stdout.write('  transfers: already populated, skipped')
            return 0
        designations = list(Designation.objects.all())
        departments = list(Department.objects.all())
        kinds = ['Promotion', 'Designation Change', 'Department Change', 'Transfer', 'Salary Revision']
        made = 0
        for i, emp in enumerate(employees):
            prev_des = new_des = prev_dep = new_dep = None
            if designations:
                new_des = emp.designation or designations[i % len(designations)]
                pool = [d for d in designations if d.id != (new_des.id if new_des else None)]
                prev_des = pool[i % len(pool)] if pool else None
            if departments:
                new_dep = emp.department or departments[i % len(departments)]
                pool = [d for d in departments if d.id != (new_dep.id if new_dep else None)]
                prev_dep = pool[(i + 3) % len(pool)] if pool else None
            base = emp.joining_date or today - timedelta(days=600)
            effective = base + timedelta(days=400 + i * 30)
            if effective > today - timedelta(days=10):
                effective = today - timedelta(days=15 + i * 8)
            EmployeeTransfer.objects.create(
                employee=emp, transfer_type=kinds[i % len(kinds)],
                previous_designation=prev_des, new_designation=new_des,
                previous_department=prev_dep, new_department=new_dep,
                effective_date=effective, effective_date_bs=bs_str(effective),
                reason=TRANSFER_REASONS[i % len(TRANSFER_REASONS)],
                remarks='Seeded demo record',
            )
            made += 1
        return made

    # ------------------------------------------------------------------ assets

    def seed_assets(self, employees, today):
        assets_made = assignments_made = 0
        if not Asset.objects.exists():
            for name, code, category, desc in ASSETS:
                Asset.objects.create(name=name, asset_code=code, category=category,
                                     description=desc, is_active=True)
            assets_made = len(ASSETS)
        else:
            self.stdout.write('  assets: already populated, skipped')

        if AssetAssignment.objects.exists():
            self.stdout.write('  assignments: already populated, skipped')
            return assets_made, 0

        assets = list(Asset.objects.all())
        conds = ['Good', 'Good', 'Fair', 'Good']
        # Every staff member holds one asset; the first three also have a
        # returned one on file, and one spare stays unassigned in the register.
        for i, emp in enumerate(employees):
            if i >= len(assets):
                break
            assigned = today - timedelta(days=20 + i * 11)
            expected = None if i % 5 == 4 else today + timedelta(days=45 + i * 6)
            AssetAssignment.objects.create(
                asset=assets[i], employee=emp, assigned_date=assigned,
                condition_on_assign=conds[i % len(conds)],
                expected_return_date=expected, remarks='Seeded demo record',
            )
            assignments_made += 1
        for slot, i in enumerate((0, 1, 2)):
            spare = len(employees) + slot
            if i >= len(employees) or spare >= len(assets):
                break
            returned = today - timedelta(days=5 + slot * 4)
            AssetAssignment.objects.create(
                asset=assets[spare], employee=employees[i],
                assigned_date=returned - timedelta(days=60),
                condition_on_assign='Good', expected_return_date=None,
                returned_date=returned, condition_on_return=['Good', 'Damaged', 'Good'][slot],
                remarks='Seeded demo record',
            )
            assignments_made += 1
        return assets_made, assignments_made
