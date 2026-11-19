from django.core.management.base import BaseCommand
from django.contrib.auth import get_user_model
from django.db import transaction
from apps.accounts.models import Permission, Role
from apps.school.models import WorkingDay, SchoolProfile
from apps.accounting.models import ChartOfAccount, AccountSeed

User = get_user_model()

DEFAULT_ACCOUNTS = [
    {'code': '1', 'name': 'Assets', 'account_type': 'Asset', 'is_group': True},
    {'code': '1.1', 'name': 'Current Assets', 'account_type': 'Asset', 'is_group': True, 'parent_code': '1'},
    {'code': '1.1.1', 'name': 'Cash in Hand', 'account_type': 'Asset', 'is_group': False, 'parent_code': '1.1'},
    {'code': '1.1.2', 'name': 'Petty Cash', 'account_type': 'Asset', 'is_group': False, 'parent_code': '1.1'},
    {'code': '1.1.3', 'name': 'Bank Accounts', 'account_type': 'Asset', 'is_group': True, 'parent_code': '1.1'},
    {'code': '1.1.4', 'name': 'Student Receivable', 'account_type': 'Asset', 'is_group': False, 'parent_code': '1.1'},
    {'code': '1.1.5', 'name': 'Inventory', 'account_type': 'Asset', 'is_group': True, 'parent_code': '1.1'},
    {'code': '1.2', 'name': 'Fixed Assets', 'account_type': 'Asset', 'is_group': True, 'parent_code': '1'},
    {'code': '1.2.1', 'name': 'Land & Building', 'account_type': 'Asset', 'is_group': False, 'parent_code': '1.2'},
    {'code': '1.2.2', 'name': 'Furniture & Fixtures', 'account_type': 'Asset', 'is_group': False, 'parent_code': '1.2'},
    {'code': '1.2.3', 'name': 'Computers & Equipment', 'account_type': 'Asset', 'is_group': False, 'parent_code': '1.2'},
    {'code': '1.2.4', 'name': 'Vehicles', 'account_type': 'Asset', 'is_group': False, 'parent_code': '1.2'},
    {'code': '2', 'name': 'Liabilities', 'account_type': 'Liability', 'is_group': True},
    {'code': '2.1', 'name': 'Current Liabilities', 'account_type': 'Liability', 'is_group': True, 'parent_code': '2'},
    {'code': '2.1.1', 'name': 'Advance Fee', 'account_type': 'Liability', 'is_group': False, 'parent_code': '2.1'},
    {'code': '2.1.2', 'name': 'Security Deposit', 'account_type': 'Liability', 'is_group': False, 'parent_code': '2.1'},
    {'code': '2.1.3', 'name': 'Salary Payable', 'account_type': 'Liability', 'is_group': False, 'parent_code': '2.1'},
    {'code': '2.1.4', 'name': 'Accounts Payable', 'account_type': 'Liability', 'is_group': False, 'parent_code': '2.1'},
    {'code': '3', 'name': 'Income', 'account_type': 'Income', 'is_group': True},
    {'code': '3.1', 'name': 'Fee Income', 'account_type': 'Income', 'is_group': True, 'parent_code': '3'},
    {'code': '3.1.1', 'name': 'Admission Fee', 'account_type': 'Income', 'is_group': False, 'parent_code': '3.1'},
    {'code': '3.1.2', 'name': 'Tuition Fee', 'account_type': 'Income', 'is_group': False, 'parent_code': '3.1'},
    {'code': '3.1.3', 'name': 'Exam Fee', 'account_type': 'Income', 'is_group': False, 'parent_code': '3.1'},
    {'code': '3.1.4', 'name': 'Transport Fee', 'account_type': 'Income', 'is_group': False, 'parent_code': '3.1'},
    {'code': '3.1.5', 'name': 'Hostel Fee', 'account_type': 'Income', 'is_group': False, 'parent_code': '3.1'},
    {'code': '3.1.6', 'name': 'Library Fee', 'account_type': 'Income', 'is_group': False, 'parent_code': '3.1'},
    {'code': '3.1.7', 'name': 'Computer Fee', 'account_type': 'Income', 'is_group': False, 'parent_code': '3.1'},
    {'code': '3.1.8', 'name': 'Fine Income', 'account_type': 'Income', 'is_group': False, 'parent_code': '3.1'},
    {'code': '3.2', 'name': 'Other Income', 'account_type': 'Income', 'is_group': True, 'parent_code': '3'},
    {'code': '3.2.1', 'name': 'Interest Income', 'account_type': 'Income', 'is_group': False, 'parent_code': '3.2'},
    {'code': '3.2.2', 'name': 'Misc Income', 'account_type': 'Income', 'is_group': False, 'parent_code': '3.2'},
    {'code': '4', 'name': 'Expenses', 'account_type': 'Expense', 'is_group': True},
    {'code': '4.1', 'name': 'Operating Expenses', 'account_type': 'Expense', 'is_group': True, 'parent_code': '4'},
    {'code': '4.1.1', 'name': 'Salary Expenses', 'account_type': 'Expense', 'is_group': False, 'parent_code': '4.1'},
    {'code': '4.1.2', 'name': 'Electricity & Water', 'account_type': 'Expense', 'is_group': False, 'parent_code': '4.1'},
    {'code': '4.1.3', 'name': 'Internet & Communication', 'account_type': 'Expense', 'is_group': False, 'parent_code': '4.1'},
    {'code': '4.1.4', 'name': 'Fuel Expenses', 'account_type': 'Expense', 'is_group': False, 'parent_code': '4.1'},
    {'code': '4.1.5', 'name': 'Stationery', 'account_type': 'Expense', 'is_group': False, 'parent_code': '4.1'},
    {'code': '4.1.6', 'name': 'Repairs & Maintenance', 'account_type': 'Expense', 'is_group': False, 'parent_code': '4.1'},
    {'code': '4.1.7', 'name': 'Rent Expenses', 'account_type': 'Expense', 'is_group': False, 'parent_code': '4.1'},
    {'code': '4.1.8', 'name': 'Misc Expenses', 'account_type': 'Expense', 'is_group': False, 'parent_code': '4.1'},
    {'code': '5', 'name': 'Equity', 'account_type': 'Equity', 'is_group': True},
    {'code': '5.1', 'name': 'Capital Account', 'account_type': 'Equity', 'is_group': False, 'parent_code': '5'},
    {'code': '5.2', 'name': 'Retained Earnings', 'account_type': 'Equity', 'is_group': False, 'parent_code': '5'},
]

PERMISSIONS = [
    {'codename': 'students.view', 'name': 'View Students', 'module': 'students'},
    {'codename': 'students.create', 'name': 'Create Student', 'module': 'students'},
    {'codename': 'students.edit', 'name': 'Edit Student', 'module': 'students'},
    {'codename': 'students.delete', 'name': 'Delete Student', 'module': 'students'},
    {'codename': 'fees.view', 'name': 'View Fees', 'module': 'fees'},
    {'codename': 'fees.create', 'name': 'Create Fee', 'module': 'fees'},
    {'codename': 'fees.edit', 'name': 'Edit Fee', 'module': 'fees'},
    {'codename': 'fees.delete', 'name': 'Delete Fee', 'module': 'fees'},
    {'codename': 'payments.view', 'name': 'View Payments', 'module': 'payments'},
    {'codename': 'payments.create', 'name': 'Record Payment', 'module': 'payments'},
    {'codename': 'payments.edit', 'name': 'Edit Payment', 'module': 'payments'},
    {'codename': 'payments.delete', 'name': 'Delete Payment', 'module': 'payments'},
    {'codename': 'accounts.view', 'name': 'View Accounts', 'module': 'accounts'},
    {'codename': 'accounts.create', 'name': 'Create Account Entry', 'module': 'accounts'},
    {'codename': 'accounts.edit', 'name': 'Edit Account Entry', 'module': 'accounts'},
    {'codename': 'accounts.delete', 'name': 'Delete Account Entry', 'module': 'accounts'},
    {'codename': 'hr.view', 'name': 'View HR', 'module': 'hr'},
    {'codename': 'hr.create', 'name': 'Create HR Record', 'module': 'hr'},
    {'codename': 'hr.edit', 'name': 'Edit HR Record', 'module': 'hr'},
    {'codename': 'hr.delete', 'name': 'Delete HR Record', 'module': 'hr'},
    {'codename': 'reports.view', 'name': 'View Reports', 'module': 'reports'},
    {'codename': 'reports.export', 'name': 'Export Reports', 'module': 'reports'},
    {'codename': 'settings.view', 'name': 'View Settings', 'module': 'settings'},
    {'codename': 'settings.edit', 'name': 'Edit Settings', 'module': 'settings'},
    {'codename': 'backup.create', 'name': 'Create Backup', 'module': 'backup'},
    {'codename': 'backup.restore', 'name': 'Restore Backup', 'module': 'backup'},
    {'codename': 'audit.view', 'name': 'View Audit Log', 'module': 'audit'},
]

WEEKDAYS = [
    {'name': 'Sunday', 'number': 0, 'is_working': True, 'start_time': '07:00', 'end_time': '14:00'},
    {'name': 'Monday', 'number': 1, 'is_working': True, 'start_time': '07:00', 'end_time': '14:00'},
    {'name': 'Tuesday', 'number': 2, 'is_working': True, 'start_time': '07:00', 'end_time': '14:00'},
    {'name': 'Wednesday', 'number': 3, 'is_working': True, 'start_time': '07:00', 'end_time': '14:00'},
    {'name': 'Thursday', 'number': 4, 'is_working': True, 'start_time': '07:00', 'end_time': '14:00'},
    {'name': 'Friday', 'number': 5, 'is_working': True, 'start_time': '07:00', 'end_time': '12:00'},
    {'name': 'Saturday', 'number': 6, 'is_working': False, 'start_time': None, 'end_time': None},
]


class Command(BaseCommand):
    help = 'Seed initial data for School ERP'

    def handle(self, *args, **options):
        self._create_admin()
        self._seed_accounts()
        self._seed_permissions()
        self._seed_roles()
        self._seed_working_days()
        self._create_default_school()
        self._create_sample_users()
        self.stdout.write(self.style.SUCCESS('Seed completed successfully!'))

    @transaction.atomic
    def _create_admin(self):
        if not User.objects.filter(username='admin').exists():
            User.objects.create_superuser(
                username='admin', email='admin@school.edu.np',
                password='admin123', role='ADMIN',
                first_name='System', last_name='Admin',
                phone='9800000000',
            )
            self.stdout.write('Admin user created (admin/admin123)')

    @transaction.atomic
    def _seed_accounts(self):
        if AccountSeed.objects.filter(seeded=True).exists():
            self.stdout.write('Accounts already seeded, skipping')
            return
        for acc in DEFAULT_ACCOUNTS:
            parent = None
            if acc.get('parent_code'):
                parent = ChartOfAccount.objects.filter(code=acc['parent_code']).first()
            ChartOfAccount.objects.get_or_create(
                code=acc['code'],
                defaults={
                    'name': acc['name'],
                    'account_type': acc['account_type'],
                    'is_group': acc['is_group'],
                    'parent': parent,
                }
            )
        AccountSeed.objects.create(seeded=True)
        self.stdout.write(f'Seeded {len(DEFAULT_ACCOUNTS)} chart of accounts')

    @transaction.atomic
    def _seed_permissions(self):
        for perm in PERMISSIONS:
            Permission.objects.get_or_create(
                codename=perm['codename'],
                defaults={'name': perm['name'], 'module': perm['module']}
            )
        self.stdout.write(f'Seeded {len(PERMISSIONS)} permissions')

    @transaction.atomic
    def _seed_roles(self):
        admin_role, _ = Role.objects.get_or_create(name='Admin', defaults={'is_system': True})
        admin_role.permissions.add(*Permission.objects.all())
        accountant_role, _ = Role.objects.get_or_create(name='Accountant', defaults={'is_system': True})
        accountant_role.permissions.add(*Permission.objects.filter(module__in=['fees', 'payments', 'accounts', 'reports']))
        teacher_role, _ = Role.objects.get_or_create(name='Teacher', defaults={'is_system': True})
        teacher_role.permissions.add(*Permission.objects.filter(codename__in=['students.view', 'reports.view']))
        self.stdout.write('Roles created')

    @transaction.atomic
    def _seed_working_days(self):
        for wd in WEEKDAYS:
            WorkingDay.objects.get_or_create(
                day_number=wd['number'],
                defaults={
                    'day_name': wd['name'],
                    'is_working': wd['is_working'],
                    'start_time': wd['start_time'],
                    'end_time': wd['end_time'],
                }
            )
        self.stdout.write('Working days created')

    @transaction.atomic
    def _create_default_school(self):
        if not SchoolProfile.objects.exists():
            SchoolProfile.objects.create(
                name='My School', address='Kathmandu, Nepal',
                phone='01-4XXXXXX', email='info@school.edu.np',
                school_type='Private', medium='English', shift='Day',
                logo='', header_text='SchoolSoftware ERP',
                footer_text='Thank you',
            )
            self.stdout.write('Default school profile created')

    @transaction.atomic
    def _create_sample_users(self):
        sample_users = [
            {'username': 'admin', 'email': 'admin@school.com', 'password': 'admin123', 'role': 'ADMIN', 'first_name': 'System', 'last_name': 'Admin', 'phone': '9800000000', 'is_superuser': True, 'is_staff': True},
            {'username': 'accountant', 'email': 'accountant@school.com', 'password': 'accountant123', 'role': 'ACCOUNTANT', 'first_name': 'Ram', 'last_name': 'Sharma', 'phone': '9800000001'},
            {'username': 'teacher1', 'email': 'teacher@school.com', 'password': 'teacher123', 'role': 'TEACHER', 'first_name': 'Sita', 'last_name': 'Thapa', 'phone': '9800000002'},
            {'username': 'staff1', 'email': 'staff@school.com', 'password': 'staff123', 'role': 'STAFF', 'first_name': 'Hari', 'last_name': 'Khadka', 'phone': '9800000003'},
            {'username': 'student1', 'email': 'student@school.com', 'password': 'student123', 'role': 'STUDENT', 'first_name': 'Gita', 'last_name': 'Rai', 'phone': '9800000004'},
            {'username': 'parent1', 'email': 'parent@school.com', 'password': 'parent123', 'role': 'PARENT', 'first_name': 'Bhim', 'last_name': 'Lama', 'phone': '9800000005'},
            {'username': 'librarian', 'email': 'librarian@school.com', 'password': 'librarian123', 'role': 'LIBRARIAN', 'first_name': 'Krishna', 'last_name': 'Poudel', 'phone': '9800000006'},
            {'username': 'receptionist', 'email': 'receptionist@school.com', 'password': 'receptionist123', 'role': 'RECEPTIONIST', 'first_name': 'Rita', 'last_name': 'Gurung', 'phone': '9800000007'},
        ]
        for u in sample_users:
            password = u.pop('password')
            is_superuser = u.pop('is_superuser', False)
            is_staff = u.pop('is_staff', False)
            user, created = User.objects.get_or_create(username=u['username'], defaults={**u, 'is_superuser': is_superuser, 'is_staff': is_staff})
            if created:
                user.set_password(password)
                user.save()
                self.stdout.write(f"Created user: {user.username} ({user.role})")
            else:
                self.stdout.write(f"User already exists: {user.username} ({user.role})")
