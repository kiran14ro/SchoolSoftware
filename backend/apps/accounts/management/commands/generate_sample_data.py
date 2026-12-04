from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from datetime import date, timedelta
import random

from apps.accounts.models import User
from apps.students.models import (
    AcademicYear, ClassRoom, Section, Student, StudentType, StudentBatch,
    StudentGroup, StudentSubtype, StudentCaste, StudentHobby,
    GuardianRelation, GuardianGroup, Guardian, StudentDocument,
    StudentMedical, StudentHistory, StudentPromotion, TeacherSubject, Scholarship,
    AdmissionApplication,
)
from apps.fees.models import (
    FeeHead, FeeStructure, Invoice, InvoiceItem, Expense,
    StudentFeeSetup, AdvancePayment, DebitNote, CreditNote,
    FeeCategory, Discount, Fine,
)
from apps.payments.models import Payment, PaymentItem, PaymentGatewayConfig
from apps.attendance.models import Attendance, LeaveRequest, HolidayAssignment
from apps.examination.models import ExamType, Exam, Subject, MarksEntry, Grade, ProgressCard
from apps.hr.models import Department, Designation, Employee, SalaryStructure, Allowance, Deduction, LeaveType
from apps.school.models import WorkingDay


class Command(BaseCommand):
    help = 'Generate 100+ sample database records across all modules'

    def handle(self, *args, **options):
        self.stdout.write(self.style.SUCCESS('Starting sample data generation...'))
        count = 0

        with transaction.atomic():
            count += self._create_academic_data()
            count += self._create_students()
            count += self._create_guardians()
            count += self._create_fee_data()
            count += self._create_invoices_and_payments()
            count += self._create_attendance_data()
            count += self._create_exam_data()
            count += self._create_hr_data()
            count += self._create_student_history()

        self.stdout.write(self.style.SUCCESS(f'Successfully created {count}+ sample records!'))

    @transaction.atomic
    def _create_academic_data(self):
        created = 0
        if AcademicYear.objects.count() == 0:
            AcademicYear.objects.create(
                name='2081/2082', start_date=date(2024, 4, 1), end_date=date(2025, 3, 31),
                is_current=True, fiscal_year='2081/082'
            )
            created += 1
        if ClassRoom.objects.count() == 0:
            for i, name in enumerate(['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10'], 1):
                ClassRoom.objects.create(name=name, order=i)
                created += 1
        if Section.objects.count() == 0:
            for cls in ClassRoom.objects.all():
                for sec in ['A', 'B', 'C']:
                    Section.objects.create(name=sec, class_room=cls)
                    created += 1
        if StudentType.objects.count() == 0:
            for st in ['Regular', 'Scholarship', 'Management']:
                StudentType.objects.create(name=st)
                created += 1
        if StudentBatch.objects.count() == 0:
            for batch in ['Morning', 'Day']:
                StudentBatch.objects.create(name=batch)
                created += 1
        if StudentGroup.objects.count() == 0:
            for g in ['Science', 'Commerce', 'Arts', 'General']:
                StudentGroup.objects.create(name=g)
                created += 1
        if StudentSubtype.objects.count() == 0:
            StudentSubtype.objects.create(name='Day Scholar')
            StudentSubtype.objects.create(name='Boarder')
            created += 2
        if StudentCaste.objects.count() == 0:
            StudentCaste.objects.create(name='Brahmin')
            StudentCaste.objects.create(name='Chhetri')
            StudentCaste.objects.create(name='Newar')
            created += 3
        if StudentHobby.objects.count() == 0:
            StudentHobby.objects.create(name='Sports')
            StudentHobby.objects.create(name='Music')
            StudentHobby.objects.create(name='Reading')
            created += 3
        if GuardianRelation.objects.count() == 0:
            for rel in ['Father', 'Mother', 'Grandfather', 'Grandmother', 'Uncle', 'Other']:
                GuardianRelation.objects.create(name=rel)
                created += 1
        if GuardianGroup.objects.count() == 0:
            GuardianGroup.objects.create(name='Local Guardian')
            GuardianGroup.objects.create(name='Distant Guardian')
            created += 2
        return created

    @transaction.atomic
    def _create_students(self):
        if Student.objects.count() >= 50:
            return 0
        created = 0
        first_names = ['Aarav', 'Sita', 'Bhim', 'Gita', 'Ram', 'Hari', 'Sita', 'Krishna', 'Rita', 'Bikash',
                       'Anil', 'Sunita', 'Rajan', 'Pooja', 'Ajay', 'Mina', 'Deepak', 'Shanti', 'Rajesh', 'Sarita',
                       'Prakash', 'Laxmi', 'Nabin', 'Samjhana', 'Bijay', 'Rekha', 'Dinesh', 'Manisha', 'Suresh', 'Kavita']
        last_names = ['Sharma', 'Thapa', 'Rai', 'Khadka', 'Lama', 'Poudel', 'Gurung', 'Tamang', 'Sherpa', 'Magar',
                       'Karki', 'Bista', 'Basnet', 'KC', 'Mishra', 'Adhikari', 'Neupane', 'Subedi', 'Joshi', 'Acharya']
        cls = ClassRoom.objects.all()
        acad = AcademicYear.objects.filter(is_current=True).first()
        st = StudentType.objects.first()
        sg = StudentGroup.objects.first()
        sub = StudentSubtype.objects.first()
        caste = StudentCaste.objects.first()
        hobby = StudentHobby.objects.first()
        batch = StudentBatch.objects.first()
        sections = Section.objects.all()
        for i in range(50 - Student.objects.count()):
            fn = random.choice(first_names)
            ln = random.choice(last_names)
            adm_no = f"ADM-{Student.objects.count() + i + 1:04d}"
            student = Student.objects.create(
                admission_no=adm_no,
                roll_no=str(random.randint(1, 40)),
                first_name=fn,
                last_name=ln,
                gender=random.choice(['M', 'F']),
                nationality='Nepali',
                religion=random.choice(['Hindu', 'Buddhist', 'Christian', 'Muslim']),
                mother_tongue='Nepali',
                address=f'Kathmandu-{random.randint(1, 35)}, Nepal',
                perm_province=random.choice(['1', '2', '3']),
                perm_district=random.choice(['Kathmandu', 'Lalitpur', 'Bhaktapur', 'Pokhara', 'Chitwan']),
                perm_municipality=f'Ward-{random.randint(1, 32)}',
                perm_ward_no=str(random.randint(1, 20)),
                admission_date=date(2024, 4, 1),
                academic_year=acad,
                current_class=random.choice(cls),
                section=random.choice(sections) if sections else None,
                previous_school='Previous School Nepal',
                father_name=f'{random.choice(first_names)} {ln}',
                father_occupation=random.choice(['Farmer', 'Business', 'Teacher', 'Driver', 'Engineer']),
                father_phone=f'98{random.randint(10000000, 99999999)}',
                mother_name=f'{random.choice(first_names)} {ln}',
                mother_occupation=random.choice(['Housewife', 'Teacher', 'Nurse', 'Worker']),
                mother_phone=f'98{random.randint(10000000, 99999999)}',
                guardian_name=f'{random.choice(first_names)} {ln}',
                guardian_relation=random.choice(['Father', 'Mother', 'Uncle']),
                guardian_phone=f'98{random.randint(10000000, 99999999)}',
                annual_income=random.randint(200000, 2000000),
                is_active=random.choice([True, True, True, False]),
                is_scholarship=random.choice([True, False]),
                scholarship_percent=random.choice([0, 0, 0, 10, 25, 50]),
                student_type=st,
                batch=batch,
                group=sg,
                subtype=sub,
                caste_setting=caste,
                hobby=hobby,
            )
            created += 1
        return created

    @transaction.atomic
    def _create_guardians(self):
        if Guardian.objects.count() >= 80:
            return 0
        created = 0
        for student in Student.objects.all():
            if Guardian.objects.filter(student=student).exists():
                continue
            first_names = ['Aarav', 'Sita', 'Ram', 'Hari', 'Krishna', 'Rita', 'Bikash', 'Anil', 'Sunita', 'Rajan']
            last_names = ['Sharma', 'Thapa', 'Rai', 'Khadka', 'Lama', 'Poudel', 'Gurung', 'Tamang', 'Sherpa', 'Magar']
            Guardian.objects.create(
                student=student,
                name=f"{student.father_name}",
                relation='Father',
                occupation=random.choice(['Farmer', 'Business', 'Teacher', 'Driver', 'Engineer']),
                phone=student.father_phone,
                email=f'guardian{student.id}@example.com',
                address=student.address,
                is_primary=True,
            )
            Guardian.objects.create(
                student=student,
                name=f"{student.mother_name}",
                relation='Mother',
                occupation=random.choice(['Housewife', 'Teacher', 'Nurse', 'Worker']),
                phone=student.mother_phone,
                email=f'guardian{student.id}m@example.com',
                address=student.address,
                is_primary=False,
            )
            created += 2
        return created

    @transaction.atomic
    def _create_fee_data(self):
        created = 0
        if FeeHead.objects.count() == 0:
            for i, (name, cond) in enumerate([
                ('Tuition Fee', 'monthly'), ('Admission Fee', 'one_time'), ('Exam Fee', 'exam'),
                ('Transport Fee', 'transport'), ('Computer Lab Fee', 'computer_lab'),
                ('Library Fee', 'library'), ('Late Fee', 'late_fee')
            ], 1):
                FeeHead.objects.create(name=name, code=f'FH-{i:03d}', condition=cond, order=i)
                created += 1
        if FeeCategory.objects.count() == 0:
            for cat in ['Academic', 'Transport', 'Co-curricular', 'Other']:
                FeeCategory.objects.create(name=cat)
                created += 1
        if FeeStructure.objects.count() == 0:
            if FeeHead.objects.count() > 0:
                for cls in ClassRoom.objects.all()[:5]:
                    for fh in FeeHead.objects.filter(condition='monthly')[:3]:
                        FeeStructure.objects.get_or_create(
                            class_room=cls, fee_head=fh, academic_year=AcademicYear.objects.filter(is_current=True).first(),
                            defaults={'amount': random.randint(1000, 5000)}
                        )
                        created += 1
        if Discount.objects.count() == 0:
            Discount.objects.create(name='Sibling Discount', discount_type='percentage', value=10, description='10% for siblings')
            Discount.objects.create(name='Early Payment', discount_type='fixed', value=500, description='Rs 500 early payment discount')
            created += 2
        if Fine.objects.count() == 0:
            Fine.objects.create(name='Late Fee', fine_type='monthly', amount=100, description='Rs 100 per month late fee')
            created += 1
        return created

    @transaction.atomic
    def _create_invoices_and_payments(self):
        created = 0
        if Invoice.objects.count() >= 60:
            return 0
        acad = AcademicYear.objects.filter(is_current=True).first()
        admin = User.objects.filter(is_superuser=True).first()
        for student in Student.objects.filter(is_active=True)[:60 - Invoice.objects.count()]:
            if Invoice.objects.filter(student=student).exists():
                continue
            fee_heads = FeeHead.objects.filter(condition='monthly')[:3]
            if not fee_heads.exists():
                continue
            invoice = Invoice.objects.create(
                student=student,
                academic_year=acad,
                issue_date=date.today() - timedelta(days=30),
                due_date=date.today() + timedelta(days=30),
                status=random.choice(['unpaid', 'partial', 'paid']),
                discount=random.choice([0, 0, 0, 200, 500]),
                fine=random.choice([0, 0, 100, 200]),
                vat=random.choice([0, 0, 50, 100]),
                amount_paid=random.choice([0, 500, 1000, 1500, 2000]),
                previous_due=0,
                created_by=admin,
            )
            created += 1
            for fh in fee_heads:
                InvoiceItem.objects.create(
                    invoice=invoice, fee_head=fh,
                    amount=random.randint(1000, 4000),
                    month=random.choice(['Baisakh', 'Jestha', 'Ashad'])
                )
                created += 1
        return created

    @transaction.atomic
    def _create_attendance_data(self):
        created = 0
        if Attendance.objects.count() >= 100:
            return 0
        teacher = User.objects.filter(role='TEACHER').first()
        today = date.today()
        for i in range(100 - Attendance.objects.count()):
            student = Student.objects.filter(is_active=True).order_by('?').first()
            if not student:
                break
            att_date = today - timedelta(days=random.randint(1, 30))
            status = random.choices(['Present', 'Absent', 'Late', 'Leave'], weights=[85, 10, 3, 2])[0]
            Attendance.objects.get_or_create(
                student=student, date=att_date, is_student=True,
                defaults={
                    'status': status,
                    'check_in': '07:30' if status == 'Present' else None,
                    'check_out': '14:00' if status == 'Present' else None,
                    'marked_by': teacher,
                }
            )
            created += 1
        return created

    @transaction.atomic
    def _create_exam_data(self):
        created = 0
        if ExamType.objects.count() == 0:
            ExamType.objects.create(name='First Terminal', code='T1')
            ExamType.objects.create(name='Second Terminal', code='T2')
            ExamType.objects.create(name='Final Exam', code='FINAL')
            created += 3
        acad = AcademicYear.objects.filter(is_current=True).first()
        exam = Exam.objects.filter(academic_year=acad).first()
        if not exam and ExamType.objects.count() > 0:
            exam = Exam.objects.create(
                name='First Terminal 2081',
                exam_type=ExamType.objects.first(),
                academic_year=acad,
                class_room=ClassRoom.objects.first(),
                start_date=date.today() - timedelta(days=30),
                end_date=date.today() - timedelta(days=15),
                is_published=True,
                description='Terminal examination results'
            )
            created += 1
        if Subject.objects.count() == 0:
            subjects = ['English', 'Nepali', 'Mathematics', 'Science', 'Social Studies', 'Health', 'Computer', 'Optional Math']
            for cls in ClassRoom.objects.all()[:5]:
                for subj in subjects:
                    Subject.objects.create(
                        name=subj, class_room=cls,
                        full_marks=100, pass_marks=35, credit_hours=1, order=subjects.index(subj)
                    )
                    created += 1
        if Grade.objects.count() == 0:
            grades = [
                ('A+', 90, 100, 4.0), ('A', 80, 89, 3.6), ('B+', 70, 79, 3.2),
                ('B', 60, 69, 2.8), ('C+', 50, 59, 2.4), ('C', 40, 49, 2.0), ('D', 0, 39, 1.0)
            ]
            for g in grades:
                Grade.objects.create(name=g[0], min_percentage=g[1], max_percentage=g[2], grade_point=g[3])
                created += 1
        if exam and MarksEntry.objects.count() < 50:
            for student in Student.objects.filter(is_active=True).order_by('?')[:40]:
                subjects = Subject.objects.filter(class_room=student.current_class)
                if not subjects.exists():
                    continue
                for subj in subjects[:4]:
                    MarksEntry.objects.get_or_create(
                        exam=exam, student=student, subject=subj,
                        defaults={
                            'theory_marks': random.randint(20, 100),
                            'practical_marks': random.randint(5, 30) if subj.has_practical else 0,
                        }
                    )
                    created += 1
        return created

    @transaction.atomic
    def _create_hr_data(self):
        created = 0
        if Department.objects.count() == 0:
            for dept in ['Administration', 'Academic', 'Finance', 'HR', 'IT', 'Facility']:
                Department.objects.create(name=dept, code=dept.upper()[:3])
                created += 1
        if Designation.objects.count() == 0:
            for dept in Department.objects.all():
                for desg in ['Manager', 'Officer', 'Assistant', 'Coordinator']:
                    Designation.objects.create(name=desg, department=dept, grade=f'L{random.randint(1,5)}')
                    created += 1
        if Employee.objects.count() >= 20:
            return 0
        for i in range(20 - Employee.objects.count()):
            dept = random.choice(Department.objects.all())
            desg = random.choice(dept.designations.all())
            emp = Employee.objects.create(
                employee_code=f'EMP{Employee.objects.count() + i + 1:03d}',
                first_name=random.choice(['Ram', 'Shyam', 'Hari', 'Gopal', 'Krishna', 'Sita', 'Anita', 'Sunita', 'Pooja', 'Rita']),
                last_name=random.choice(['Sharma', 'Thapa', 'Rai', 'Khadka', 'Lama', 'Poudel', 'Gurung', 'Tamang']),
                gender=random.choice(['M', 'F']),
                phone=f'98{random.randint(10000000, 99999999)}',
                department=dept,
                designation=desg,
                joining_date=date(2020, 1, 1) + timedelta(days=random.randint(0, 1500)),
                employment_type=random.choice(['Permanent', 'Temporary', 'Contract', 'Probation']),
                shift=random.choice(['Morning', 'Day', 'Evening']),
                qualification='Bachelor Degree',
                experience_years=random.randint(0, 20),
                is_active=True,
            )
            created += 1
        if Allowance.objects.count() == 0:
            Allowance.objects.create(name='House Rent Allowance', code='HRA', is_percentage=True, default_amount=20)
            Allowance.objects.create(name='Transport Allowance', code='TA', is_percentage=False, default_amount=2000)
            Allowance.objects.create(name='Medical Allowance', code='MA', is_percentage=True, default_amount=10)
            created += 3
        if Deduction.objects.count() == 0:
            # Percentages belong in `default_rate`; `default_amount` is only
            # for fixed deductions. The old values (10 and 1 rupees) made the
            # catalogue show "Percentage / rate 0 / amount Rs. 10".
            Deduction.objects.create(name='Provident Fund', code='PF',
                                     is_percentage=True, default_rate=10,
                                     default_amount=0, calculation_base='basic',
                                     is_mandatory=True)
            Deduction.objects.create(name='Social Security Fund', code='SSF',
                                     is_percentage=True, default_rate=1,
                                     default_amount=0, calculation_base='basic',
                                     is_mandatory=True)
            created += 2
        if LeaveType.objects.count() == 0:
            LeaveType.objects.create(name='Sick Leave', code='SL', days_per_year=15, is_paid=True)
            LeaveType.objects.create(name='Casual Leave', code='CL', days_per_year=12, is_paid=True)
            LeaveType.objects.create(name='Annual Leave', code='AL', days_per_year=20, is_paid=True)
            created += 3
        return created

    @transaction.atomic
    def _create_student_history(self):
        created = 0
        if StudentHistory.objects.count() >= 50:
            return 0
        for student in Student.objects.filter(is_active=True).order_by('?')[:30]:
            if StudentHistory.objects.filter(student=student).exists():
                continue
            usr = User.objects.filter(role='ADMIN').first()
            StudentHistory.objects.create(
                student=student,
                event_type=random.choice(['admission', 'scholarship', 'fee_change', 'promotion', 'achievement']),
                description=f'{student.full_name} record updated',
                reference_date=date.today() - timedelta(days=random.randint(1, 365)),
                created_by=usr,
            )
            created += 1
        return created
