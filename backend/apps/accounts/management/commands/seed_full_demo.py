"""Seed a complete, realistic school demo dataset for Nepal.

Creates 4 Nepali academic sessions (2080/2081 ... 2083/2084) with 20 students
in every session, and data across every major module:

  * Academic sessions, classes (One..Ten) + sections, lookups
  * 80 students with guardians, academic records and scholarships
  * Fee categories, fee heads, class-wise fee structures
  * Monthly + one-time invoices and payments (via the authoritative
    payments engine, so ledgers/receipts/invoice status stay consistent)
  * Student + teacher attendance and summaries
  * Exams, subjects, grade scale, marks, progress cards, routines
  * HR (seed_hr_setup + seed_teachers), library, transport, hostel, income,
    facilities - all via the project's own idempotent seed commands

Usage:
    python manage.py seed_full_demo
    python manage.py seed_full_demo --per-session 25
    python manage.py seed_full_demo --force     # reseed sessions that exist
"""
import random
from datetime import date, time, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.students.models import (
    AcademicYear, ClassRoom, Section, Student, StudentAcademicRecord,
    Guardian, Scholarship, StudentType, StudentCaste,
    Faculty, Level, Program,
)
from apps.students.utils import generate_next_admission_no
from apps.fees.models import (
    FeeCategory, FeeHead, FeeStructure, Invoice, InvoiceItem, Expense,
    StudentFeeSetup, NEPAL_MONTHS,
)
from apps.fees.services import next_invoice_no
from apps.payments.models import Payment
from apps.payments.services import process_payment
from apps.attendance.models import (
    Attendance, AttendanceSummary, LeaveRequest, HolidayAssignment,
)
from apps.examination.models import (
    ExamType, Exam, Subject, MarksEntry, Grade, ProgressCard, ExamRoutine,
    ClassRoutine,
)
from apps.school.models import SchoolProfile, FiscalYear, Holiday

User = get_user_model()
random.seed(2083)

# ---------------------------------------------------------------------------
# Nepal sessions: BS year -> (start AD, end AD). Baisakh 1 falls mid-April.
# ---------------------------------------------------------------------------
SESSIONS = [
    ('2080/2081', date(2023, 4, 14), date(2024, 4, 13), '2080/081'),
    ('2081/2082', date(2024, 4, 14), date(2025, 4, 14), '2081/082'),
    ('2082/2083', date(2025, 4, 15), date(2026, 4, 14), '2082/083'),
    ('2083/2084', date(2026, 4, 15), date(2027, 4, 14), '2083/084'),
]
CURRENT_SESSION = '2083/2084'

CLASS_NAMES = ['One', 'Two', 'Three', 'Four', 'Five',
               'Six', 'Seven', 'Eight', 'Nine', 'Ten']

SUBJECT_NAMES = ['Com Nepali', 'English', 'Mathematics', 'Science',
                 'Social', 'Computer', 'Opt Math']

# A class does not study every subject in the school. Keep the mapping here so
# the Class Subject screen shows a different list per class instead of the same
# seven subjects for all ten classes. Values are 1-based class numbers.
SUBJECT_CLASS_NUMBERS = {
    'Com Nepali': range(1, 11),   # Nepali: every grade
    'English': range(1, 11),
    'Mathematics': range(1, 11),
    'Science': range(3, 11),      # introduced from class Three
    'Social': range(4, 11),       # introduced from class Four
    'Computer': range(5, 11),     # introduced from class Five
    'Opt Math': range(9, 11),     # elective for Secondary grades
}

# Level / faculty / programme attached to each class so the setup filters have
# something real to narrow on. Higher Secondary classes are not part of the
# demo (One..Ten), but the rule is kept for schools that add them.
def class_level_number(order):
    if order <= 5:
        return 1   # Primary (1-5)
    if order <= 8:
        return 2   # Lower Secondary (6-8)
    if order <= 10:
        return 3   # Secondary (9-10)
    return 4       # Higher Secondary (11-12)

MALE_NAMES = ['Aarav', 'Sujan', 'Bibek', 'Nabin', 'Prakash', 'Roshan', 'Sagar',
              'Milan', 'Kiran', 'Dipesh', 'Anish', 'Sandesh', 'Umesh', 'Ganesh',
              'Hari', 'Ram', 'Suraj', 'Rajan', 'Aayush', 'Suman']
FEMALE_NAMES = ['Sita', 'Gita', 'Anita', 'Sunita', 'Pooja', 'Sneha', 'Rita',
                'Nisha', 'Bimala', 'Sarita', 'Kritika', 'Sabina', 'Manisha',
                'Rekha', 'Pratiksha', 'Karuna', 'Laxmi', 'Bina', 'Anjali', 'Roshni']
SURNAMES = ['Shrestha', 'Thapa', 'Gurung', 'Rai', 'Limbu', 'Magar', 'Tamang',
            'Karki', 'Adhikari', 'Poudel', 'Bhattarai', 'Basnet', 'Dhakal',
            'Sharma', 'Chhetri', 'Maharjan', 'Singh', 'Khadka']

ADDRESSES = [
    ('3', 'Bagmati', 'Kathmandu', 'Kathmandu Metropolitan City', '10', 'New Baneshwor'),
    ('3', 'Bagmati', 'Lalitpur', 'Lalitpur Metropolitan City', '6', 'Patan'),
    ('3', 'Bagmati', 'Bhaktapur', 'Bhaktapur Municipality', '4', 'Durbar Square'),
    ('1', 'Koshi', 'Morang', 'Biratnagar Metropolitan City', '8', 'Main Road'),
    ('4', 'Gandaki', 'Kaski', 'Pokhara Metropolitan City', '12', 'Lakeside'),
    ('5', 'Lumbini', 'Rupandehi', 'Butwal Sub-Metropolitan City', '5', 'Traffic Chowk'),
    ('2', 'Madhesh', 'Dhanusha', 'Janakpurdham Sub-Metropolitan City', '3', 'Station Road'),
    ('7', 'Sudurpashchim', 'Kailali', 'Dhangadhi Sub-Metropolitan City', '2', 'Campus Road'),
]

OCCUPATIONS = ['Farmer', 'Teacher', 'Businessman', 'Driver', 'Engineer',
               'Doctor', 'Shopkeeper', 'Government Officer', 'Nurse', 'Tailor']

FEE_HEADS = [
    # name, code, condition, frequency, category, amount fn(class_no)
    ('Tuition Fee', 'TUI', 'monthly', 'monthly', 'Academic',
     lambda c: 1200 + c * 300),
    ('Admission Fee', 'ADM', 'one_time', 'one_time', 'Academic',
     lambda c: 2500 + c * 200),
    ('Exam Fee', 'EXAM', 'exam', 'one_time', 'Academic',
     lambda c: 700 + c * 50),
    ('Library Fee', 'LIB', 'library', 'one_time', 'Facility',
     lambda c: 400),
    ('Computer Lab Fee', 'COMP', 'computer_lab', 'one_time', 'Facility',
     lambda c: 600),
    ('Sports Fee', 'SPORTS', 'one_time', 'one_time', 'Facility',
     lambda c: 350),
    ('Stationery Fee', 'STAT', 'one_time', 'one_time', 'Other',
     lambda c: 500),
]

GRADES = [
    ('A+', 90, 100, '4.00'), ('A', 80, 89.99, '3.60'),
    ('B+', 70, 79.99, '3.20'), ('B', 60, 69.99, '2.80'),
    ('C+', 50, 59.99, '2.40'), ('C', 40, 49.99, '2.00'),
    ('D', 35, 39.99, '1.60'), ('NG', 0, 34.99, '0.00'),
]

NEPAL_HOLIDAYS = [
    ('Nepali New Year (Baisakh 1)', '2083-04-01'),
    ('Labour Day', '2083-04-18'),
    ('Buddha Jayanti', '2083-05-15'),
    ('Janai Purnima', '2083-05-30'),
    ('Krishna Janmashtami', '2083-06-08'),
    ('Ghatasthapana (Dashain)', '2083-06-28'),
    ('Vijaya Dashami', '2083-07-06'),
    ('Laxmi Puja (Tihar)', '2083-07-25'),
    ('Chhath Parva', '2083-08-03'),
    ('Prithvi Jayanti', '2083-09-11'),
    ('Christmas', '2083-09-25'),
    ('Maghe Sankranti', '2083-10-17'),
    ('Maha Shivaratri', '2083-11-15'),
    ('Holi', '2084-01-03'),
]


def to_bs(d):
    """Best-effort AD -> BS (YYYY-MM-DD). Falls back to an empty string."""
    try:
        import nepali_datetime
        return nepali_datetime.date.from_datetime_date(d).strftime('%Y-%m-%d')
    except Exception:
        return ''


class Command(BaseCommand):
    help = 'Seed 4 Nepali sessions x 20 students with data across every module.'

    def add_arguments(self, parser):
        parser.add_argument('--per-session', type=int, default=20,
                            help='Students per academic session (default 20).')
        parser.add_argument('--force', action='store_true',
                            help='Re-seed a session that already has students.')

    def handle(self, *args, **options):
        self.per_session = options['per_session']
        self.force = options['force']
        self.admin = User.objects.filter(role='ADMIN').first() or User.objects.first()

        self.stdout.write(self.style.MIGRATE_HEADING(
            '\n== SchoolSoftware full demo seed =='))

        self.school_profile()
        years = self.academic_years()
        classes = self.classrooms()
        self.school_setup_extra(years)
        self.lookups()
        self.grades()
        self.fee_setup(years, classes)

        for name, start, end, fiscal in SESSIONS:
            self.seed_session(years[name], classes)

        self.expenses()
        self.hr_and_modules()
        self.attendance_extras()

        self.summary()

    # -- School -----------------------------------------------------------
    def school_profile(self):
        profile = SchoolProfile.objects.first()
        if not profile:
            profile = SchoolProfile()
        profile.name = profile.name or 'Shree Saraswati Secondary School'
        if profile.name == 'My School':
            profile.name = 'Shree Saraswati Secondary School'
        profile.address = 'New Baneshwor, Kathmandu, Nepal'
        profile.phone = '01-4112233'
        profile.email = 'info@saraswatischool.edu.np'
        profile.website = 'www.saraswatischool.edu.np'
        profile.pan_no = '301234567'
        profile.registration_no = 'REG-2075-4412'
        profile.established_year = '2050'
        profile.school_type = 'Private'
        profile.medium = 'English'
        profile.shift = 'Day'
        profile.principal_name = 'Mr. Ram Prasad Sharma'
        profile.vice_principal_name = 'Mrs. Sunita Karki'
        profile.accountant_name = 'Mr. Bishal Adhikari'
        profile.nepali_name = 'श्री सरस्वती माध्यमिक विद्यालय'
        profile.nepali_address = 'नयाँ बानेश्वर, काठमाडौं'
        profile.province = 'Bagmati'
        profile.district = 'Kathmandu'
        profile.municipality = 'Kathmandu Metropolitan City'
        profile.ward_no = '10'
        profile.save()
        self.stdout.write(f'  school profile: {profile.name}')

    def academic_years(self):
        years = {}
        for name, start, end, fiscal in SESSIONS:
            year, _ = AcademicYear.objects.get_or_create(
                name=name,
                defaults={
                    'start_date': start,
                    'end_date': end,
                    'start_date_bs': f'{name[:4]}-01-01',
                    'end_date_bs': f'{name[5:9]}-12-30',
                    'fiscal_year': fiscal,
                },
            )
            years[name] = year
        # Only one current year - set it last so save() clears the others.
        current = years[CURRENT_SESSION]
        current.is_current = True
        current.save()
        self.stdout.write(f'  academic years: {", ".join(years)} (current {CURRENT_SESSION})')
        return years

    def classrooms(self):
        school_faculty, _ = Faculty.objects.get_or_create(name='School')
        neb, _ = Program.objects.get_or_create(name='NEB')
        levels = {}
        for level_id, label in ((1, 'Primary (1-5)'), (2, 'Lower Secondary (6-8)'),
                                (3, 'Secondary (9-10)'), (4, 'Higher Secondary (11-12)')):
            levels[level_id], _ = Level.objects.get_or_create(name=label)

        classes = {}
        for i, name in enumerate(CLASS_NAMES, start=1):
            room, _ = ClassRoom.objects.get_or_create(name=name, defaults={'order': i})
            room.faculty = school_faculty
            room.level = levels[class_level_number(i)]
            room.program = neb if i >= 9 else None
            room.save(update_fields=['faculty', 'level', 'program'])
            classes[name] = room
        for room in classes.values():
            for sec_name in ('A', 'B'):
                section, _ = Section.objects.get_or_create(name=sec_name)
                section.class_rooms.add(room)
        self.stdout.write(f'  classes: {len(classes)} with sections A/B')
        return classes

    def school_setup_extra(self, years):
        for name, start, end, fiscal in SESSIONS:
            fy, _ = FiscalYear.objects.get_or_create(
                name=fiscal,
                defaults={
                    'start_date': date(start.year, 7, 17),
                    'end_date': date(end.year, 7, 16),
                    'start_date_bs': fiscal,
                },
            )
        current_fy = FiscalYear.objects.filter(name=SESSIONS[-1][3]).first()
        if current_fy:
            current_fy.is_current = True
            current_fy.save()

        for hname, hbs in NEPAL_HOLIDAYS:
            Holiday.objects.get_or_create(
                name=hname, defaults={'date_bs': hbs, 'is_optional': False})

    def lookups(self):
        self.student_types = {}
        for n in ('Regular', 'Scholarship'):
            self.student_types[n], _ = StudentType.objects.get_or_create(name=n)
        self.castes = {}
        for n in ('Brahmin', 'Chhetri', 'Newar', 'Janajati', 'Dalit', 'Madhesi'):
            self.castes[n], _ = StudentCaste.objects.get_or_create(name=n)

    def grades(self):
        for name, lo, hi, gp in GRADES:
            Grade.objects.get_or_create(
                name=name,
                defaults={
                    'min_percentage': Decimal(str(lo)),
                    'max_percentage': Decimal(str(hi)),
                    'grade_point': Decimal(gp),
                },
            )
        self.stdout.write('  grade scale ready')

    def fee_setup(self, years, classes):
        self.categories = {}
        for cname in ('Academic', 'Facility', 'Transport', 'Hostel', 'Other'):
            self.categories[cname], _ = FeeCategory.objects.get_or_create(
                name=cname)

        self.heads = {}
        for order, (name, code, condition, frequency, category, _fn) in \
                enumerate(FEE_HEADS):
            head, _ = FeeHead.objects.get_or_create(
                code=code,
                defaults={
                    'name': name,
                    'condition': condition,
                    'frequency': frequency,
                    'fee_category': self.categories[category],
                    'order': order,
                    'collection_months': '',
                },
            )
            self.heads[code] = head

        structures = 0
        for year in years.values():
            for i, cname in enumerate(CLASS_NAMES, start=1):
                room = classes[cname]
                for name, code, condition, frequency, category, fn in FEE_HEADS:
                    _obj, created = FeeStructure.objects.get_or_create(
                        class_room=room,
                        fee_head=self.heads[code],
                        academic_year=year,
                        defaults={'amount': Decimal(str(fn(i)))},
                    )
                    if created:
                        structures += 1
        self.stdout.write(f'  fee heads: {len(self.heads)}, structures: {structures}')

    # -- One academic session ---------------------------------------------
    def seed_session(self, year, classes):
        has_students = Student.objects.filter(academic_year=year).exists()
        if has_students and not self.force:
            self.stdout.write(self.style.WARNING(
                f'  {year.name}: already has students - skipped (use --force)'))
            return

        with transaction.atomic():
            students = self.create_students(year, classes)
            self.create_invoices_and_payments(year, students)
            if year.name == CURRENT_SESSION:
                self.create_attendance(year, students)
            self.create_exams(year, classes, students)

        self.stdout.write(self.style.SUCCESS(
            f'  {year.name}: {len(students)} students + fees + exams'))

    def create_students(self, year, classes):
        students = []
        classes_list = CLASS_NAMES
        for idx in range(self.per_session):
            class_name = classes_list[idx % len(classes_list)]
            room = classes[class_name]
            class_no = CLASS_NAMES.index(class_name) + 1
            section_name = 'A' if (idx // len(classes_list)) % 2 == 0 else 'B'
            if (idx % 2) == 1:
                section_name = 'B' if section_name == 'A' else 'A'
            section = Section.objects.filter(
                name=section_name, class_rooms=room).first()

            gender = 'F' if idx % 2 else 'M'
            first = (FEMALE_NAMES if gender == 'F' else MALE_NAMES)[
                idx % len(FEMALE_NAMES)]
            last = SURNAMES[(idx * 3 + class_no) % len(SURNAMES)]
            age = class_no + 5
            dob = date(year.start_date.year - age, (idx % 12) + 1,
                       (idx % 27) + 1)
            addr = ADDRESSES[idx % len(ADDRESSES)]

            student = Student.objects.create(
                admission_no=generate_next_admission_no(),
                roll_no=str((idx // len(classes_list)) + 1),
                first_name=first,
                last_name=last,
                gender=gender,
                date_of_birth=dob,
                date_of_birth_bs=to_bs(dob),
                nationality='Nepali',
                religion='Hindu',
                mother_tongue='Nepali',
                caste=random.choice(list(self.castes)),
                phone=f'98{40 + idx:02d}{100000 + idx * 7:06d}'[:10],
                email=f'{first.lower()}.{last.lower()}{idx}@student.school.np',
                address=addr[4],
                perm_province=addr[0],
                perm_district=addr[2],
                perm_municipality=addr[3],
                perm_ward_no=addr[4],
                admission_date=year.start_date,
                admission_date_bs=to_bs(year.start_date),
                academic_year=year,
                current_class=room,
                section=section,
                student_type=self.student_types['Regular'],
                caste_setting=self.castes.get(random.choice(list(self.castes))),
                father_name=f'{random.choice(MALE_NAMES)} {last}',
                father_occupation=random.choice(OCCUPATIONS),
                father_phone=f'98{41 + idx:02d}{200000 + idx * 3:06d}'[:10],
                mother_name=f'{random.choice(FEMALE_NAMES)} {last}',
                mother_occupation=random.choice(OCCUPATIONS),
                mother_phone=f'98{42 + idx:02d}{300000 + idx * 5:06d}'[:10],
                guardian_name=f'{random.choice(MALE_NAMES)} {last}',
                guardian_phone=f'98{43 + idx:02d}{400000 + idx * 9:06d}'[:10],
                annual_income=Decimal(str(random.choice(
                    [80000, 120000, 150000, 200000, 250000, 350000]))),
                is_active=True,
            )

            # Scholarship on every 7th student.
            if idx % 7 == 3:
                student.is_scholarship = True
                student.scholarship_percent = Decimal('25.00')
                student.save()
                Scholarship.objects.create(
                    student=student,
                    scholarship_type=random.choice(
                        ['partial', 'merit', 'need']),
                    amount=Decimal(str(1500 + idx * 50)),
                    percentage=Decimal('25.00'),
                    academic_year=year,
                    start_date=year.start_date,
                    is_active=True,
                )
                StudentFeeSetup.objects.get_or_create(
                    student=student,
                    fee_head=self.heads['TUI'],
                    academic_year=year,
                    defaults={
                        'rate': Decimal('1200'),
                        'discount_pct': Decimal('25.00'),
                        'discount': Decimal('0'),
                        'benefit_type': 'scholarship',
                        'benefit_label': 'Scholarship 25%',
                        'scholarship': 'Scholarship 25%',
                    },
                )

            Guardian.objects.create(
                student=student, name=student.father_name, relation='Father',
                phone=student.father_phone, occupation=student.father_occupation,
                address=addr[4], is_primary=True)
            Guardian.objects.create(
                student=student, name=student.mother_name, relation='Mother',
                phone=student.mother_phone, occupation=student.mother_occupation,
                address=addr[4], is_primary=False)

            StudentAcademicRecord.objects.get_or_create(
                student=student, academic_year=year,
                defaults={
                    'class_room': room,
                    'section': section,
                    'roll_no': student.roll_no,
                    'status': 'active',
                    'promotion_status': 'active',
                },
            )

            # Present-session transport / hostel flags for the module seeds.
            if year.name == CURRENT_SESSION:
                flags = {}
                if idx % 5 == 0:
                    flags['is_bus_holder'] = True
                if idx % 4 == 0:
                    flags['is_hosteler'] = True
                if flags:
                    for k, v in flags.items():
                        setattr(student, k, v)
                    student.save(update_fields=list(flags))

            students.append(student)
        return students

    def create_invoices_and_payments(self, year, students):
        months = [m[0] for m in NEPAL_MONTHS]
        today = date.today()
        is_current = year.name == CURRENT_SESSION
        if is_current:
            months = [m for i, m in enumerate(months)
                      if year.start_date + timedelta(days=30 * i) <= today]
            months = months or months[:1]

        one_time_codes = ['EXAM', 'LIB', 'COMP', 'SPORTS', 'STAT']
        is_past = not is_current

        for s_idx, student in enumerate(students):
            # One-time invoice: admission + session charges.
            self._make_invoice(
                student, year, year.start_date, due_offset=15,
                lines=[('ADM', Decimal(str(FEE_HEADS[1][5](
                    CLASS_NAMES.index(student.current_class.name) + 1))), '')])
            charges = []
            class_no = CLASS_NAMES.index(student.current_class.name) + 1
            for code in one_time_codes:
                fn = next(f for f in FEE_HEADS if f[1] == code)[5]
                charges.append((code, Decimal(str(fn(class_no))), ''))
            self._make_invoice(
                student, year, year.start_date + timedelta(days=10),
                due_offset=30, lines=charges)

            # Monthly tuition invoices.
            tuition_fn = next(f for f in FEE_HEADS if f[1] == 'TUI')[5]
            tuition_amount = Decimal(str(tuition_fn(class_no)))
            for m_idx, month in enumerate(months):
                issue = year.start_date + timedelta(days=30 * m_idx)
                self._make_invoice(
                    student, year, issue, due_offset=30,
                    lines=[('TUI', tuition_amount, month)])

            # Payments: past sessions fully settled, current session mixed.
            if is_past:
                ratio = Decimal('1.00') if s_idx % 9 else Decimal('0.90')
            else:
                ratio = [Decimal('1.00'), Decimal('1.00'), Decimal('0.80'),
                         Decimal('0.60'), Decimal('0.40'), Decimal('0.00')
                         ][s_idx % 6]
            self._pay_student(student, year, ratio)

    def _make_invoice(self, student, year, issue, due_offset, lines):
        invoice = Invoice.objects.create(
            student=student,
            academic_year=year,
            invoice_no=next_invoice_no(),
            issue_date=issue,
            due_date=issue + timedelta(days=due_offset),
            issue_date_bs=to_bs(issue),
            due_date_bs=to_bs(issue + timedelta(days=due_offset)),
            status='unpaid',
            created_by=self.admin,
        )
        for code, amount, month in lines:
            InvoiceItem.objects.create(
                invoice=invoice,
                fee_head=self.heads[code],
                amount=amount,
                month=month,
                description=self.heads[code].name,
            )
        return invoice

    def _pay_student(self, student, year, ratio):
        items = list(InvoiceItem.objects.filter(
            invoice__student=student,
            invoice__academic_year=year,
        ).select_related('invoice'))
        if not items:
            return
        total_due = sum((Decimal(i.amount) for i in items), Decimal('0'))
        cash = (total_due * ratio).quantize(Decimal('1'))
        if cash <= 0:
            return
        invoice_items = [{
            'invoice_id': i.invoice_id,
            'fee_head_id': i.fee_head_id,
            'month': i.month or '',
        } for i in items]
        pay_date = min(year.start_date + timedelta(days=60), date.today()) \
            if year.name == CURRENT_SESSION else year.start_date + timedelta(days=45)
        try:
            process_payment(
                student=student,
                academic_year=year,
                amount=cash,
                payment_mode=random.choice(['cash', 'esewa', 'khalti', 'bank']),
                date=pay_date,
                date_bs=to_bs(pay_date),
                invoice_items=invoice_items,
                user=self.admin,
                remarks='Demo seed payment',
            )
        except Exception as exc:  # keep seeding even if one allocation is odd
            self.stderr.write(f'    payment skipped for {student.admission_no}: {exc}')

    def create_attendance(self, year, students):
        start = max(year.start_date, date.today() - timedelta(days=75))
        marked = 0
        rows = []
        summaries = []
        d = start
        while d <= date.today():
            if d.weekday() != 5:  # Saturday holiday
                for student in students:
                    roll = random.random()
                    if roll < 0.88:
                        status = 'Present'
                    elif roll < 0.93:
                        status = 'Absent'
                    elif roll < 0.97:
                        status = 'Late'
                    else:
                        status = random.choice(['Half-Day', 'Leave'])
                    rows.append(Attendance(
                        student=student, date=d, date_bs=to_bs(d),
                        status=status, is_student=True, marked_by=self.admin))
                    marked += 1
            d += timedelta(days=1)
        Attendance.objects.bulk_create(rows, batch_size=500)

        for student in students:
            present = Attendance.objects.filter(
                student=student, date__gte=start, status='Present').count()
            summaries.append(AttendanceSummary(
                student=student, class_room=student.current_class,
                academic_year=year, total_days=len(
                    [r for r in rows if r.student_id == student.id]),
                present_days=present))
        AttendanceSummary.objects.bulk_create(summaries, batch_size=200)
        self.stdout.write(f'    attendance rows: {marked}')

    def create_exams(self, year, classes, students):
        # Examination Setup follows the Exam Fee collection calendar, so every
        # billed quarter carries a serial label on the fee-collection screen:
        # Ashadh=First Terminal, Ashwin=Second, Poush=Third, Chaitra=Final.
        from apps.examination.exam_schedule import align_exams_for_year

        exams = align_exams_for_year(year)

        subjects = {}
        year_exam_types = list(ExamType.objects.filter(academic_year=year))
        for sname in SUBJECT_NAMES:
            subject, _ = Subject.objects.get_or_create(
                name=sname, academic_year=year,
                defaults={'code': sname[:3].upper(), 'full_marks': 100,
                          'pass_marks': 35, 'order': SUBJECT_NAMES.index(sname)},
            )
            class_numbers = SUBJECT_CLASS_NUMBERS.get(sname, range(1, 11))
            subject.class_rooms.set(
                [classes[name] for i, name in enumerate(CLASS_NAMES, start=1)
                 if i in class_numbers]
            )
            subject.exam_types.set(year_exam_types)
            subjects[sname] = subject

        if year.name != CURRENT_SESSION:
            return

        # Marks + progress cards for the completed First Terminal exam.
        exam = exams['TERM1']
        for student in students:
            for sname in SUBJECT_NAMES:
                theory = Decimal(str(random.randint(38, 98)))
                MarksEntry.objects.get_or_create(
                    exam=exam, student=student, subject=subjects[sname],
                    defaults={'theory_marks': theory, 'entered_by': self.admin})

        ranks = self._build_progress_cards(exam, students, subjects)

        # Exam routine (First Terminal) across classes.
        for name in CLASS_NAMES:
            room = classes[name]
            for idx, sname in enumerate(SUBJECT_NAMES):
                exam_date = exam.start_date + timedelta(days=idx)
                ExamRoutine.objects.get_or_create(
                    exam=exam, class_room=room, subject=subjects[sname],
                    defaults={
                        'exam_date': exam_date,
                        'start_time': time(10, 0),
                        'end_time': time(12, 0),
                        'full_marks_theory': Decimal('100'),
                        'pass_marks_theory': Decimal('35'),
                    },
                )

        # Weekly class routine for the running session.
        days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
        teacher_users = list(User.objects.filter(role='TEACHER'))
        for name in CLASS_NAMES:
            room = classes[name]
            for d_idx, day in enumerate(days):
                for period in range(1, 6):
                    sname = SUBJECT_NAMES[(d_idx + period) % len(SUBJECT_NAMES)]
                    teacher = (teacher_users[(period + d_idx) % len(teacher_users)]
                               if teacher_users else None)
                    ClassRoutine.objects.get_or_create(
                        academic_year=year,
                        class_room=room,
                        day=day,
                        period_number=period,
                        defaults={
                            'subject': subjects[sname],
                            'teacher': teacher,
                            'start_time': time(10 + period, 0),
                            'end_time': time(10 + period, 45),
                        },
                    )
        self.stdout.write(f'    exams, marks and routines for {len(students)} students')

    def _build_progress_cards(self, exam, students, subjects):
        data = []
        for student in students:
            entries = MarksEntry.objects.filter(exam=exam, student=student)
            obtained = sum((Decimal(e.total_marks or 0) for e in entries),
                           Decimal('0'))
            full = Decimal(len(SUBJECT_NAMES) * 100)
            pct = (obtained / full * 100).quantize(Decimal('0.01')) if full else Decimal('0')
            grade = next((g for g in GRADES if pct >= Decimal(str(g[1]))), GRADES[-1])
            data.append((student, obtained, full, pct, grade[0], Decimal(grade[3])))

        data.sort(key=lambda r: r[3], reverse=True)
        for rank, (student, obtained, full, pct, grade, gp) in enumerate(data, 1):
            ProgressCard.objects.get_or_create(
                exam=exam, student=student,
                defaults={
                    'total_marks_obtained': obtained,
                    'total_full_marks': full,
                    'percentage': pct,
                    'grade': grade,
                    'grade_point': gp,
                    'rank': rank,
                    'gpa': gp,
                    'remarks': 'Keep it up!' if pct >= Decimal('60') else 'Needs improvement',
                },
            )
        return data

    def attendance_extras(self):
        employees = list(self.hr_employees())
        if not employees:
            return
        rows = []
        for emp in employees:
            for offset in range(10):
                d = date.today() - timedelta(days=offset)
                if d.weekday() == 5:
                    continue
                rows.append((emp, d))
        Attendance.objects.bulk_create(
            [Attendance(teacher=emp, date=d, date_bs=to_bs(d),
                        status='Present', is_student=False, marked_by=self.admin)
             for emp, d in rows], batch_size=500, ignore_conflicts=True)
        for emp in employees[:3]:
            LeaveRequest.objects.get_or_create(
                employee=emp, leave_type='Casual',
                start_date=date.today() + timedelta(days=5),
                defaults={
                    'end_date': date.today() + timedelta(days=6),
                    'reason': 'Personal work',
                    'status': 'Pending',
                })

    def hr_employees(self):
        from apps.hr.models import Employee
        return Employee.objects.filter(is_active=True)

    def expenses(self):
        items = [
            ('Teacher salary - Baisakh', 'Salary', 185000, 0),
            ('Stationery purchase', 'Stationery', 24500, 12),
            ('Electricity bill', 'Electricity', 18300, 20),
            ('Furniture repair', 'Furniture', 9200, 35),
            ('Bus fuel', 'Transport', 42000, 48),
            ('Annual day event', 'Event', 65000, 60),
            ('Drinking water maintenance', 'Maintenance', 7600, 75),
            ('Sports equipment', 'Other', 15400, 90),
        ]
        for title, category, amount, offset in items:
            d = date.today() - timedelta(days=offset)
            Expense.objects.get_or_create(
                title=title, date=d,
                defaults={'category': category, 'amount': Decimal(str(amount))})
        self.stdout.write(f'  expenses: {Expense.objects.count()}')

    # -- Optional module seeds (each is idempotent) -----------------------
    def hr_and_modules(self):
        commands = [
            ('seed_chart_of_accounts', {}),
            ('seed_hr_setup', {}),
            ('seed_teachers', {'count': 25}),
            ('seed_facilities', {}),
            ('seed_income', {}),
            ('seed_library', {}),
            ('seed_transport', {}),
            ('seed_hostel', {}),
            ('seed_cas', {}),
        ]
        for name, kwargs in commands:
            try:
                call_command(name, **kwargs, verbosity=0)
                self.stdout.write(self.style.SUCCESS(f'  ran {name}'))
            except Exception as exc:
                self.stdout.write(self.style.WARNING(
                    f'  {name} skipped: {exc}'))

    def summary(self):
        self.stdout.write(self.style.MIGRATE_HEADING('\n== Seed summary =='))
        counts = [
            ('AcademicYears', AcademicYear.objects.count()),
            ('Classes', ClassRoom.objects.count()),
            ('Students', Student.objects.count()),
            ('Guardians', Guardian.objects.count()),
            ('Scholarships', Scholarship.objects.count()),
            ('FeeHeads', FeeHead.objects.count()),
            ('FeeStructures', FeeStructure.objects.count()),
            ('Invoices', Invoice.objects.count()),
            ('InvoiceItems', InvoiceItem.objects.count()),
            ('Payments', Payment.objects.count()),
            ('Expenses', Expense.objects.count()),
            ('Attendances', Attendance.objects.count()),
            ('Exams', Exam.objects.count()),
            ('Subjects', Subject.objects.count()),
            ('MarksEntries', MarksEntry.objects.count()),
            ('ProgressCards', ProgressCard.objects.count()),
        ]
        for label, value in counts:
            self.stdout.write(f'  {label:<16} {value}')
        self.stdout.write(self.style.SUCCESS('\nDemo data ready.'))
