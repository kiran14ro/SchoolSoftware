from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction
from datetime import date

from apps.examination.models import Subject
from apps.hr.models import Department, Designation, Employee, TeacherSubjectAssignment
from apps.students.models import AcademicYear, ClassRoom

User = get_user_model()

TEACHERS = [
    # first, middle, last, gender, dob, phone, department, designation, subjects+classes, qualification, exp
    ('Bishal', '', 'Adhikari', 'M', '1988-03-12', '9801234501', 'Science', 'Senior Teacher',
     [('Mathematics', 'Six'), ('Mathematics', 'Seven')], 'M.Sc. + B.Ed.', 12),
    ('Sarita', '', 'Ghimire', 'F', '1990-07-25', '9801234502', 'Science', 'Teacher',
     [('Science', 'Nine'), ('Science', 'Ten')], 'B.Sc. + B.Ed.', 8),
    ('Rajesh', 'Kumar', 'Shrestha', 'M', '1985-11-08', '9801234503', 'Science', 'Senior Teacher',
     [('Opt Math', 'Ten'), ('Mathematics', 'Ten')], 'M.Sc. (Optics), B.Ed.', 15),
    ('Anita', '', 'Basnet', 'F', '1992-01-19', '9801234504', 'Academic', 'Teacher',
     [('English', 'Eight'), ('English', 'Nine')], 'B.A. + B.Ed. (English)', 6),
    ('Dipesh', '', 'Rajbhandari', 'M', '1993-05-30', '9801234505', 'Academic', 'Teacher',
     [('Social', 'Seven'), ('Social', 'Eight')], 'B.A. + B.Ed.', 5),
    ('Nirmala', '', 'Thapa', 'F', '1989-09-14', '9801234506', 'Academic', 'Senior Teacher',
     [('Com Nepali', 'One'), ('Com Nepali', 'Two')], 'M.A. + B.Ed.', 11),
    ('Sanjay', '', 'Karki', 'M', '1991-04-02', '9801234507', 'IT', 'Teacher',
     [('Computer', 'Nine'), ('Computer', 'Ten')], 'B.Sc. IT + B.Ed.', 7),
    ('Manisha', '', 'Poudel', 'F', '1994-12-21', '9801234508', 'Science', 'Teacher',
     [('Science', 'Six'), ('Science', 'Seven')], 'B.Sc. + B.Ed.', 4),
    ('Gopal', 'Bahadur', 'Chhetri', 'M', '1983-02-17', '9801234509', 'Science', 'Head Teacher',
     [('Mathematics', 'Eight'), ('Mathematics', 'Nine')], 'M.Sc. + M.Ed.', 18),
    ('Pratiksha', '', 'Sharma', 'F', '1995-06-09', '9801234510', 'Academic', 'Teacher',
     [('English', 'Six'), ('English', 'Seven')], 'B.A. + B.Ed.', 3),
    ('Suresh', '', 'Magar', 'M', '1986-08-23', '9801234511', 'Science', 'Teacher',
     [('Science', 'Four'), ('Science', 'Five')], 'B.Sc. + B.Ed.', 9),
    ('Rekha', '', 'Dhakal', 'F', '1990-10-11', '9801234512', 'Academic', 'Teacher',
     [('Social', 'Six'), ('Social', 'Seven')], 'B.A. + B.Ed.', 7),
    ('Arjun', '', 'Lama', 'M', '1996-03-05', '9801234513', 'IT', 'Assistant Teacher',
     [('Computer', 'Seven'), ('Computer', 'Eight')], 'B.Sc. IT + B.Ed.', 2),
    ('Kamala', '', 'Tamang', 'F', '1987-01-28', '9801234514', 'Science', 'Senior Teacher',
     [('Science', 'Three'), ('Science', 'Four')], 'B.Sc. + B.Ed.', 13),
    ('Deepak', '', 'Neupane', 'M', '1992-07-16', '9801234515', 'Academic', 'Teacher',
     [('Com Nepali', 'Three'), ('Com Nepali', 'Four')], 'B.A. + B.Ed.', 6),
    ('Sunita', '', 'Khadka', 'F', '1993-11-03', '9801234516', 'Science', 'Teacher',
     [('Mathematics', 'Three'), ('Mathematics', 'Four')], 'B.Sc. + B.Ed.', 5),
    ('Bikash', '', 'Thapa', 'M', '1989-05-22', '9801234517', 'IT', 'Teacher',
     [('Computer', 'Grade 5'), ('Computer', 'Six')], 'B.Sc. IT + B.Ed.', 8),
    ('Laxmi', '', 'Gurung', 'F', '1991-09-27', '9801234518', 'Academic', 'Teacher',
     [('English', 'Four'), ('English', 'Five')], 'B.A. + B.Ed.', 6),
    ('Nabin', '', 'Rai', 'M', '1994-02-14', '9801234519', 'Science', 'Teacher',
     [('Science', 'Two'), ('Science', 'Three')], 'B.Sc. + B.Ed.', 3),
    ('Sarita', 'Kumari', 'Bhandari', 'F', '1990-12-08', '9801234520', 'Academic', 'Senior Teacher',
     [('Com Nepali', 'Five'), ('Com Nepali', 'Six')], 'M.A. + B.Ed.', 10),
]

ADDRESSES = [
    ('3', 'Kathmandu', 'Kathmandu Metropolitan City', '16', 'Koteshwor'),
    ('3', 'Lalitpur', 'Lalitpur Metropolitan City', '5', 'Gwarko'),
    ('3', 'Bhaktapur', 'Bhaktapur Municipality', '4', 'Sallaghari'),
    ('3', 'Kathmandu', 'Kageshwori Manohara Municipality', '9', 'Tinkune'),
    ('5', 'Kaski', 'Pokhara Metropolitan City', '17', 'Nayapul'),
    ('1', 'Koshi', 'Biratnagar Metropolitan City', '10', 'Rangeli'),
    ('3', 'Kathmandu', 'Tokha Municipality', '3', 'Tuhu'),
    ('3', 'Kaski', 'Pokhara Metropolitan City', '8', 'Bindu'),
    ('3', 'Bhaktapur', 'Suryabinayak Municipality', '2', 'Khumaltar'),
    ('3', 'Lalitpur', 'Godawari Municipality', '7', 'Godawari'),
]

QUALIFICATIONS_CYCLE = ['+ B.Ed.', '', '']


class Command(BaseCommand):
    help = 'Seed the database with sample teacher records (default 20).'

    def add_arguments(self, parser):
        parser.add_argument('--count', type=int, default=20, help='Number of teachers to create.')
        parser.add_argument('--clear', action='store_true', help='Delete seeded teachers before creating.')

    @transaction.atomic
    def handle(self, *args, **options):
        count = min(options['count'], len(TEACHERS))
        current_year = AcademicYear.objects.filter(is_current=True).first() or AcademicYear.objects.first()

        if options['clear']:
            names = [(t[0], t[2]) for t in TEACHERS]
            employees = Employee.objects.filter(first_name__in=[n[0] for n in names])
            TeacherSubjectAssignment.objects.filter(employee__in=employees).delete()
            User.objects.filter(pk__in=employees.values_list('user_id', flat=True)).delete()
            deleted, _ = employees.delete()
            self.stdout.write(f'Cleared {deleted} old rows.')

        created = 0
        for index, (first, middle, last, gender, dob, phone, dept_name,
                    desig_name, subjects, qualification, experience) in enumerate(TEACHERS[:count]):
            if Employee.objects.filter(first_name=first, last_name=last).exists():
                continue

            dept, _ = Department.objects.get_or_create(
                name=dept_name, defaults={'code': dept_name[:3].upper()})
            desig, _ = Designation.objects.get_or_create(
                name=desig_name, department=dept, defaults={'grade': ''})

            emp = Employee(
                employee_code=self.next_code(),
                first_name=first,
                middle_name=middle,
                last_name=last,
                date_of_birth=date.fromisoformat(dob),
                date_of_birth_bs='',
                gender=gender,
                phone=phone,
                email=f'{first.lower()}.{last.lower()}@school.com',
                department=dept,
                designation=desig,
                joining_date=date(2024, 4, 1),
                joining_date_bs='2080-12-19',
                employment_type='Permanent' if index % 4 else 'Contract',
                shift=['Morning', 'Day', 'Evening'][index % 3],
                qualification=qualification,
                experience_years=experience,
                bank_name=['Nabil Bank', 'Everest Bank', 'Himal Bank', 'NMB Bank'][index % 4],
                bank_account_no=f'{100000000 + index * 1237}',
                pan_no=f'PAN{4000 + index}',
                ssf_no=f'{2024000000 + index}',
                cit_no='' if index % 3 else f'{3000000 + index}',
                is_active=True,
            )

            prov, dist, muni, ward, street = ADDRESSES[index % len(ADDRESSES)]
            emp.perm_province = prov
            emp.perm_district = dist
            emp.perm_municipality = muni
            emp.perm_ward_no = ward
            emp.address = f'{street}, {muni}, {dist}'
            emp.save()

            self.create_login(emp, index)

            for sub_name, room_name in subjects:
                subject = Subject.objects.filter(name=sub_name).first()
                room = ClassRoom.objects.filter(name=room_name).first()
                if not subject or not room:
                    continue
                TeacherSubjectAssignment.objects.get_or_create(
                    employee=emp, subject=subject, class_room=room, academic_year=current_year,
                    defaults={'is_active': True})

            created += 1
            self.stdout.write(f'  {emp.employee_code}  {emp.full_name:<28} {dept.name}/{desig.name}')

        self.stdout.write(self.style.SUCCESS(f'\n{created} teacher banaayo.'))

    def next_code(self):
        last = Employee.objects.order_by('-id').first()
        number = len(Employee.objects.filter(employee_code__startswith='EMP')) + 1
        while Employee.objects.filter(employee_code=f'EMP{number:04d}').exists():
            number += 1
        return f'EMP{number:04d}'

    def create_login(self, emp, index):
        base = ''.join(c for c in f'{emp.first_name}{emp.last_name}'.lower() if c.isalnum())
        username, counter = base, 1
        while User.objects.filter(username__iexact=username).exists():
            counter += 1
            username = f'{base}{counter}'

        user = User.objects.create_user(
            username=username,
            password='teacher123',
            email=emp.email,
            first_name=emp.first_name,
            last_name=emp.last_name,
        )
        user.role = 'TEACHER'
        user.phone = emp.phone
        user.is_verified = True
        user.save()

        emp.user = user
        emp.save(update_fields=['user'])
        self.stdout.write(f'       login: {username} / teacher123')
