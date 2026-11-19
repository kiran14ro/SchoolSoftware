from decimal import Decimal

from django.conf import settings
from django.db import models
from django.utils import timezone

NEPAL_PROVINCES = [
    ('1', 'Koshi'), ('2', 'Madhesh'), ('3', 'Bagmati'),
    ('4', 'Gandaki'), ('5', 'Lumbini'), ('6', 'Karnali'), ('7', 'Sudurpashchim'),
]


class Department(models.Model):
    name = models.CharField(max_length=100, unique=True)
    code = models.CharField(max_length=20, unique=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'departments'
        ordering = ['name']

    def __str__(self):
        return self.name


class Designation(models.Model):
    name = models.CharField(max_length=100)
    code = models.CharField(max_length=20, unique=True, null=True)
    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name='designations')
    staff_type = models.ForeignKey('hr.StaffType', on_delete=models.SET_NULL, null=True, blank=True, related_name='designations')
    grade = models.CharField(max_length=20, blank=True, help_text='e.g. Level 1, Level 2')
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'designations'
        ordering = ['name']

    def __str__(self):
        return self.name


class StaffType(models.Model):
    """Configurable teaching / non-teaching classification.

    Kept as a table rather than a choice field so the school can add its own
    categories without a migration.
    """
    name = models.CharField(max_length=100, unique=True)
    code = models.CharField(max_length=20, unique=True)
    category = models.CharField(max_length=20, choices=[('Teaching', 'Teaching'), ('Non-Teaching', 'Non-Teaching')], default='Non-Teaching')
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'staff_types'
        ordering = ['category', 'name']

    def __str__(self):
        return self.name


class EmploymentType(models.Model):
    name = models.CharField(max_length=100, unique=True)
    code = models.CharField(max_length=20, unique=True)
    is_paid = models.BooleanField(default=True)
    is_contractual = models.BooleanField(default=False, help_text='Contract staff need a contract record')
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'employment_types'
        ordering = ['name']

    def __str__(self):
        return self.name


class Shift(models.Model):
    name = models.CharField(max_length=100, unique=True)
    code = models.CharField(max_length=20, unique=True)
    start_time = models.TimeField(null=True, blank=True)
    end_time = models.TimeField(null=True, blank=True)
    late_after_minutes = models.PositiveIntegerField(default=15, help_text='Minutes after start before marked Late')
    half_day_minutes = models.PositiveIntegerField(default=240, help_text='Minutes below which the day counts as Half-Day')
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'shifts'
        ordering = ['start_time', 'name']

    def __str__(self):
        return self.name


class Employee(models.Model):
    GENDER_CHOICES = [
        ('M', 'Male'),
        ('F', 'Female'),
        ('O', 'Other'),
    ]
    EMPLOYMENT_TYPE_CHOICES = [
        ('Permanent', 'Permanent'),
        ('Temporary', 'Temporary'),
        ('Contract', 'Contract'),
        ('Probation', 'Probation'),
        ('Intern', 'Intern'),
    ]
    SHIFT_CHOICES = [
        ('Morning', 'Morning'),
        ('Day', 'Day'),
        ('Evening', 'Evening'),
        ('Night', 'Night'),
    ]

    employee_code = models.CharField(max_length=30, unique=True)
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='employee')
    first_name = models.CharField(max_length=100)
    middle_name = models.CharField(max_length=100, blank=True)
    last_name = models.CharField(max_length=100)
    date_of_birth = models.DateField(null=True, blank=True)
    date_of_birth_bs = models.CharField(max_length=20, blank=True)
    gender = models.CharField(max_length=1, choices=GENDER_CHOICES)
    phone = models.CharField(max_length=20)
    email = models.EmailField(blank=True)
    address = models.TextField(blank=True)
    perm_province = models.CharField(max_length=20, choices=NEPAL_PROVINCES, blank=True)
    perm_district = models.CharField(max_length=50, blank=True)
    perm_municipality = models.CharField(max_length=100, blank=True)
    perm_ward_no = models.CharField(max_length=10, blank=True)
    department = models.ForeignKey(Department, on_delete=models.SET_NULL, null=True, blank=True, related_name='employees')
    designation = models.ForeignKey(Designation, on_delete=models.SET_NULL, null=True, blank=True, related_name='employees')
    staff_type = models.ForeignKey(StaffType, on_delete=models.SET_NULL, null=True, blank=True, related_name='employees')
    joining_date = models.DateField()
    joining_date_bs = models.CharField(max_length=20, blank=True)
    contract_end_date = models.DateField(null=True, blank=True)
    contract_end_date_bs = models.CharField(max_length=20, blank=True)
    employment_type = models.CharField(max_length=20, choices=EMPLOYMENT_TYPE_CHOICES, default='Permanent')
    shift = models.CharField(max_length=10, choices=SHIFT_CHOICES, default='Day')
    qualification = models.TextField(blank=True)
    experience_years = models.IntegerField(default=0)
    bank_name = models.CharField(max_length=100, blank=True)
    bank_account_no = models.CharField(max_length=50, blank=True)
    pan_no = models.CharField(max_length=30, blank=True)
    ssf_no = models.CharField(max_length=30, blank=True, help_text='Social Security Fund No')
    cit_no = models.CharField(max_length=30, blank=True, help_text='Citizen Investment Trust No')
    photo = models.ImageField(upload_to='employees/', null=True, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    # --- profile detail (added for the Staff Management module) ---
    name_bs = models.CharField(max_length=150, blank=True, help_text='Name in Nepali')
    blood_group = models.CharField(max_length=10, blank=True)
    marital_status = models.CharField(max_length=20, blank=True)
    nationality = models.CharField(max_length=50, default='Nepalese')
    religion = models.CharField(max_length=50, blank=True)
    citizenship_no = models.CharField(max_length=50, blank=True)
    citizenship_issue_date = models.DateField(null=True, blank=True)
    citizenship_issue_date_bs = models.CharField(max_length=20, blank=True)
    citizenship_issue_district = models.CharField(max_length=50, blank=True)

    alt_phone = models.CharField(max_length=20, blank=True)
    emergency_contact_name = models.CharField(max_length=150, blank=True)
    emergency_contact_relation = models.CharField(max_length=50, blank=True)
    emergency_contact_phone = models.CharField(max_length=20, blank=True)

    temp_province = models.CharField(max_length=20, choices=NEPAL_PROVINCES, blank=True)
    temp_district = models.CharField(max_length=50, blank=True)
    temp_municipality = models.CharField(max_length=100, blank=True)
    temp_ward_no = models.CharField(max_length=10, blank=True)
    temp_address = models.TextField(blank=True)

    probation_start_date = models.DateField(null=True, blank=True)
    probation_end_date = models.DateField(null=True, blank=True)
    confirmation_date = models.DateField(null=True, blank=True)
    contract_start_date = models.DateField(null=True, blank=True)
    reporting_manager = models.ForeignKey('self', on_delete=models.SET_NULL, null=True, blank=True, related_name='subordinates')
    work_location = models.CharField(max_length=100, blank=True)
    previous_organization = models.CharField(max_length=150, blank=True)
    previous_designation = models.CharField(max_length=100, blank=True)
    branch = models.ForeignKey('school.Branch', on_delete=models.SET_NULL, null=True, blank=True, related_name='employees')

    # --- teacher-only ---
    teaching_level = models.CharField(max_length=100, blank=True)
    subject_specialization = models.CharField(max_length=150, blank=True)
    license_no = models.CharField(max_length=50, blank=True)
    license_issue_date = models.DateField(null=True, blank=True)
    license_expiry_date = models.DateField(null=True, blank=True)

    # --- bank / payroll extras ---
    bank_branch = models.CharField(max_length=100, blank=True)
    bank_account_holder = models.CharField(max_length=150, blank=True)
    bank_account_type = models.CharField(max_length=20, blank=True)
    pf_no = models.CharField(max_length=30, blank=True, help_text='Provident Fund No')

    # --- lifecycle (spec: never hard-delete staff) ---
    exit_date = models.DateField(null=True, blank=True, help_text='Last working day once exited')
    working_status = models.CharField(max_length=20, choices=[
        ('Active', 'Active'), ('On Leave', 'On Leave'), ('Notice Period', 'Notice Period'),
        ('Exited', 'Exited'), ('Suspended', 'Suspended'),
    ], default='Active', db_index=True)

    class Meta:
        db_table = 'employees'
        ordering = ['employee_code']
        indexes = [
            models.Index(fields=['is_active', 'working_status']),
            models.Index(fields=['last_name', 'first_name']),
            models.Index(fields=['department', 'designation']),
            # The staff dashboard aggregates on these, so keep them indexed.
            models.Index(fields=['joining_date'], name='emp_joining_idx'),
            models.Index(fields=['exit_date'], name='emp_exit_idx'),
            models.Index(fields=['date_of_birth'], name='emp_dob_idx'),
        ]

    @property
    def full_name(self):
        parts = [self.first_name]
        if self.middle_name:
            parts.append(self.middle_name)
        parts.append(self.last_name)
        return ' '.join(parts)

    @property
    def is_teaching(self):
        return bool(self.staff_type and self.staff_type.category == 'Teaching')

    def __str__(self):
        return f"{self.employee_code} - {self.full_name}"


class SalaryStructure(models.Model):
    employee = models.ForeignKey('hr.Employee', on_delete=models.CASCADE, related_name='salary_structures')
    academic_year = models.ForeignKey(
        'students.AcademicYear', on_delete=models.PROTECT, null=True, blank=True,
        related_name='salary_structures',
        help_text='Which session this package belongs to. A new session needs its own '
                  'row per staff - carry the old figures forward with the roll-over action '
                  'rather than editing last session\'s history.',
    )
    effective_from = models.DateField()
    effective_from_bs = models.CharField(max_length=20, blank=True)
    basic_salary = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    house_rent = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    dearness_allowance = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    transport_allowance = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    medical_allowance = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    education_allowance = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    bonus_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    pf_deduct_percent = models.DecimalField(max_digits=5, decimal_places=2, default=10, help_text='Provident Fund %')
    ssf_deduct_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0, help_text='Social Security Fund %')
    cit_deduct_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0, help_text='Citizen Investment Trust %')
    tax_deduct_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    gross_salary = models.DecimalField(max_digits=12, decimal_places=2, default=0, help_text='Total = basic + allowances')
    total_deductions = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    net_salary = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'salary_structures'
        ordering = ['-effective_from']
        # One package per staff per session. Without this a payroll run could
        # pick between two active rows for the same person purely by date, which
        # is how last session's figures silently pay this session's staff.
        unique_together = ['employee', 'academic_year']

    def __str__(self):
        return f"{self.employee} - {self.academic_year or 'no session'} - {self.effective_from}"

    def recalculate_totals(self):
        """Keep the cached gross/deductions/net in step with the component fields.

        Payroll preview and generation read `gross_salary` directly. Computing it
        only in the browser meant an API/admin edit could leave a stale figure
        behind and silently pay the wrong amount, so the model is now the single
        place these three numbers are derived.
        """
        cent = Decimal('0.01')
        basic = Decimal(self.basic_salary or 0)
        allowances = sum((Decimal(v or 0) for v in (
            self.house_rent, self.dearness_allowance, self.transport_allowance,
            self.medical_allowance, self.education_allowance,
        )), Decimal('0'))
        allowances += basic * Decimal(self.bonus_percent or 0) / Decimal('100')
        gross = basic + allowances
        statutory = basic * sum((Decimal(v or 0) for v in (
            self.pf_deduct_percent, self.ssf_deduct_percent,
            self.cit_deduct_percent, self.tax_deduct_percent,
        )), Decimal('0')) / Decimal('100')
        self.gross_salary = gross.quantize(cent)
        self.total_deductions = statutory.quantize(cent)
        self.net_salary = (gross - statutory).quantize(cent)

    def save(self, *args, **kwargs):
        self.recalculate_totals()
        # DRF's update() calls save(update_fields=...). Without adding these the
        # recomputed values would stay in memory and never reach the database.
        if kwargs.get('update_fields') is not None:
            kwargs['update_fields'] = set(kwargs['update_fields']) | {
                'gross_salary', 'total_deductions', 'net_salary',
            }
        super().save(*args, **kwargs)


class Payslip(models.Model):
    STATUS_CHOICES = [
        ('Draft', 'Draft'),
        ('Generated', 'Generated'),
        ('Paid', 'Paid'),
        ('Cancelled', 'Cancelled'),
    ]

    employee = models.ForeignKey('hr.Employee', on_delete=models.CASCADE, related_name='payslips')
    salary_structure = models.ForeignKey(SalaryStructure, on_delete=models.SET_NULL, null=True, blank=True)
    payslip_no = models.CharField(max_length=30, unique=True)
    month = models.IntegerField(help_text='1-12')
    year = models.IntegerField(help_text='e.g. 2080')
    basic_salary = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    allowances = models.JSONField(default=dict, help_text='JSON of allowance_name: amount')
    deductions = models.JSONField(default=dict, help_text='JSON of deduction_name: amount')
    total_allowances = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    total_deductions = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    gross_pay = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    net_pay = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    status = models.CharField(max_length=15, choices=STATUS_CHOICES, default='Draft')
    payment_date = models.DateField(null=True, blank=True)
    payment_date_bs = models.CharField(max_length=20, blank=True)
    # Mirrors the fee side so the finance desk records a salary payout the same
    # way it records a fee receipt: how the money moved, and the reference.
    payment_mode = models.CharField(
        max_length=20,
        choices=[('cash', 'Cash'), ('cheque', 'Cheque'), ('bank_transfer', 'Bank Transfer'),
                 ('mobile_wallet', 'Mobile Wallet'), ('other', 'Other')],
        blank=True,
    )
    transaction_id = models.CharField(max_length=80, blank=True)
    remarks = models.TextField(blank=True)
    generated_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'payslips'
        ordering = ['-year', '-month']

    def save(self, *args, **kwargs):
        if not self.payslip_no:
            # Same convention as the payroll engine: PS-{year}{mm}-{code}.
            self.payslip_no = f'PS-{int(self.year or 0)}{int(self.month or 0):02d}-{self.employee.employee_code}'
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.employee} - {self.month}/{self.year}"


class Allowance(models.Model):
    name = models.CharField(max_length=100, unique=True)
    code = models.CharField(max_length=20, unique=True)
    is_percentage = models.BooleanField(default=False, help_text='If True, amount is % of basic')
    default_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'allowances'
        ordering = ['name']

    def __str__(self):
        return self.name


class Deduction(models.Model):
    """The catalogue of things that can come off a salary.

    This used to be a dead list - the payroll engine only ever read the four
    `*_deduct_percent` columns on SalaryStructure, so nothing typed here reached
    a payslip. It is now the single place a deduction is defined, and every
    month's actual deduction is written against one of these rows.

    `category` is what keeps the books honest. An absence, a loan installment
    and a fine are all money off the same payslip, but they are different things
    to the school: a loan is recovered, a fine might be contested, an absence
    is a policy outcome. Reporting them separately is the whole reason this is
    not one `Deduction Amount` field on the payslip.
    """

    CATEGORY_CHOICES = [
        ('statutory', 'Statutory — PF / SSF / CIT / Tax'),
        ('absent', 'Absent Deduction'),
        ('unpaid_leave', 'Unpaid Leave'),
        ('late', 'Late Coming'),
        ('loan_installment', 'Loan Installment'),
        ('salary_advance', 'Salary Advance Recovery'),
        ('fine', 'Fine / Penalty'),
        ('insurance', 'Insurance'),
        ('welfare', 'Staff Welfare'),
        ('other', 'Other Deduction'),
        ('manual', 'Manual Adjustment'),
    ]

    # What a percentage is applied to. Kept as a setting rather than assumed,
    # because PF on basic and tax on gross are both common and give different
    # numbers from the same rate.
    CALCULATION_BASE_CHOICES = [
        ('basic', 'Basic Salary'),
        ('basic_allowances', 'Basic + Allowances'),
        ('gross', 'Gross Salary'),
        ('taxable', 'Taxable Salary'),
        ('fixed', 'No base — fixed amount'),
    ]

    name = models.CharField(max_length=100, unique=True)
    code = models.CharField(max_length=20, unique=True)
    category = models.CharField(max_length=20, choices=CATEGORY_CHOICES, default='other', db_index=True)
    # is_percentage stays the calculation method: False = fixed amount, True = rate.
    calculation_base = models.CharField(
        max_length=20, choices=CALCULATION_BASE_CHOICES, default='fixed',
        help_text='Only meaningful when this is a percentage.',
    )
    is_automatic = models.BooleanField(
        default=False,
        help_text='Worked out from attendance or leave, not typed by hand.',
    )
    is_recurring = models.BooleanField(
        default=False, help_text='Recurs every payroll while the staff assignment is active.')
    is_percentage = models.BooleanField(default=False)
    default_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    default_rate = models.DecimalField(
        max_digits=5, decimal_places=2, default=0, help_text='Percent, when is_percentage is on.')
    is_mandatory = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    account_code = models.CharField(
        max_length=10, blank=True, db_index=True,
        help_text='Chart-of-accounts code this deduction is posted to when payroll journals.',
    )
    description = models.TextField(blank=True)

    class Meta:
        db_table = 'deductions'
        ordering = ['category', 'name']

    def __str__(self):
        return self.name


class LeaveType(models.Model):
    name = models.CharField(max_length=100, unique=True)
    code = models.CharField(max_length=20, unique=True)
    days_per_year = models.PositiveIntegerField()
    is_paid = models.BooleanField(default=True)
    is_carry_forward = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['name']

    def __str__(self):
        return self.name


class EmployeeLeave(models.Model):
    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('approved', 'Approved'),
        ('rejected', 'Rejected'),
        ('cancelled', 'Cancelled'),
    ]
    employee = models.ForeignKey(Employee, on_delete=models.CASCADE, related_name='leaves')
    leave_type = models.ForeignKey(LeaveType, on_delete=models.CASCADE)
    start_date = models.DateField()
    end_date = models.DateField()
    total_days = models.PositiveIntegerField()
    reason = models.TextField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')
    approved_by = models.ForeignKey('accounts.User', on_delete=models.SET_NULL, null=True, blank=True, related_name='hr_approved_leaves')
    document = models.FileField(upload_to='leaves/', null=True, blank=True)
    remarks = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            # Leave balance + "on leave today" filter on status and the date range.
            models.Index(fields=['status', 'start_date'], name='empl_status_start_idx'),
            models.Index(fields=['start_date', 'end_date'], name='empl_range_idx'),
        ]

    def __str__(self):
        return f"{self.employee} - {self.leave_type} ({self.start_date} to {self.end_date})"


class TeacherSubjectAssignment(models.Model):
    employee = models.ForeignKey(Employee, on_delete=models.CASCADE, related_name='subject_assignments')
    subject = models.ForeignKey('examination.Subject', on_delete=models.CASCADE, related_name='teacher_assignments')
    class_room = models.ForeignKey('students.ClassRoom', on_delete=models.CASCADE, null=True, blank=True, related_name='teacher_assignments')
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE, null=True, blank=True, related_name='teacher_assignments')
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'teacher_subject_assignments'
        ordering = ['employee__employee_code', 'subject__name']
        unique_together = ['employee', 'subject', 'class_room', 'academic_year']

    def __str__(self):
        parts = [self.employee.full_name, self.subject.name]
        if self.class_room:
            parts.append(self.class_room.name)
        return ' - '.join(parts)


# ---------------------------------------------------------------------------
# Staff Management module
#
# Everything below hangs off `Employee`, which stays the single staff record.
# A staff member who can log in, teaches, takes attendance and gets paid is
# still one row here - `Employee.user` is the optional login link. Nothing in
# this module introduces a second staff/teacher/person table.
# ---------------------------------------------------------------------------


class EmployeeQualification(models.Model):
    employee = models.ForeignKey(Employee, on_delete=models.CASCADE, related_name='qualifications')
    qualification = models.CharField(max_length=100)
    board_university = models.CharField(max_length=150, blank=True)
    institution = models.CharField(max_length=150, blank=True)
    major_subject = models.CharField(max_length=150, blank=True)
    passed_year = models.CharField(max_length=20, blank=True)
    division_gpa = models.CharField(max_length=50, blank=True)
    certificate_no = models.CharField(max_length=50, blank=True)
    document = models.FileField(upload_to='hr/qualifications/', null=True, blank=True)
    remarks = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'employee_qualifications'
        ordering = ['-passed_year', '-created_at']

    def __str__(self):
        return f"{self.employee.employee_code} - {self.qualification}"


class StaffDocumentType(models.Model):
    name = models.CharField(max_length=100, unique=True)
    code = models.CharField(max_length=20, unique=True)
    has_expiry = models.BooleanField(default=True)
    is_sensitive = models.BooleanField(default=False)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'staff_document_types'
        ordering = ['name']

    def __str__(self):
        return self.name


class EmployeeDocument(models.Model):
    employee = models.ForeignKey(Employee, on_delete=models.CASCADE, related_name='documents')
    document_type = models.ForeignKey(StaffDocumentType, on_delete=models.PROTECT)
    document_number = models.CharField(max_length=80, blank=True)
    issue_date = models.DateField(null=True, blank=True)
    issue_date_bs = models.CharField(max_length=20, blank=True)
    expiry_date = models.DateField(null=True, blank=True)
    expiry_date_bs = models.CharField(max_length=20, blank=True)
    issuing_authority = models.CharField(max_length=150, blank=True)
    file = models.FileField(upload_to='hr/documents/', null=True, blank=True)
    remarks = models.TextField(blank=True)
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='uploaded_staff_documents')
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'employee_documents'
        ordering = ['-uploaded_at']
        indexes = [
            # The dashboard lists documents expiring soon / already expired.
            models.Index(fields=['expiry_date'], name='empdoc_expiry_idx'),
        ]

    def __str__(self):
        return f"{self.employee.employee_code} - {self.document_type}"


class TrainingType(models.Model):
    name = models.CharField(max_length=100, unique=True)
    code = models.CharField(max_length=20, unique=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'training_types'
        ordering = ['name']

    def __str__(self):
        return self.name


class EmployeeTraining(models.Model):
    employee = models.ForeignKey(Employee, on_delete=models.CASCADE, related_name='trainings')
    training_type = models.ForeignKey(TrainingType, on_delete=models.SET_NULL, null=True, blank=True)
    name = models.CharField(max_length=150)
    organizer = models.CharField(max_length=150, blank=True)
    trainer = models.CharField(max_length=150, blank=True)
    location = models.CharField(max_length=150, blank=True)
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    duration_hours = models.DecimalField(max_digits=6, decimal_places=2, default=0)
    certificate = models.FileField(upload_to='hr/training/', null=True, blank=True)
    remarks = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'employee_trainings'
        ordering = ['-start_date']

    def __str__(self):
        return f"{self.employee.employee_code} - {self.name}"


class PerformanceCriterion(models.Model):
    name = models.CharField(max_length=100, unique=True)
    code = models.CharField(max_length=20, unique=True)
    weight = models.DecimalField(max_digits=5, decimal_places=2, default=0, help_text='Weight % used for the overall score')
    max_score = models.DecimalField(max_digits=5, decimal_places=2, default=10)
    applies_to = models.CharField(max_length=20, choices=[('All', 'All'), ('Teaching', 'Teaching'), ('Non-Teaching', 'Non-Teaching')], default='All')
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'performance_criteria'
        ordering = ['name']

    def __str__(self):
        return self.name


class PerformanceEvaluation(models.Model):
    employee = models.ForeignKey(Employee, on_delete=models.CASCADE, related_name='performances')
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.SET_NULL, null=True, blank=True, related_name='staff_performances')
    period = models.CharField(max_length=100, blank=True, help_text='e.g. Term 1, Annual 2081')
    evaluator = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='staff_performances_given')
    scores = models.JSONField(default=dict, help_text='{criterion_code: score}')
    overall_score = models.DecimalField(max_digits=6, decimal_places=2, default=0)
    remarks = models.TextField(blank=True)
    recommendations = models.TextField(blank=True)
    next_evaluation_date = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'performance_evaluations'
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.employee.employee_code} - {self.period or 'Evaluation'}"


class ContractType(models.Model):
    name = models.CharField(max_length=100, unique=True)
    code = models.CharField(max_length=20, unique=True)
    duration_months = models.PositiveIntegerField(default=12)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'contract_types'
        ordering = ['name']

    def __str__(self):
        return self.name


class EmployeeContract(models.Model):
    employee = models.ForeignKey(Employee, on_delete=models.CASCADE, related_name='contracts')
    contract_type = models.ForeignKey(ContractType, on_delete=models.SET_NULL, null=True, blank=True)
    contract_number = models.CharField(max_length=60, blank=True)
    start_date = models.DateField()
    start_date_bs = models.CharField(max_length=20, blank=True)
    end_date = models.DateField()
    end_date_bs = models.CharField(max_length=20, blank=True)
    salary = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    terms = models.TextField(blank=True)
    attachment = models.FileField(upload_to='hr/contracts/', null=True, blank=True)
    is_renewed = models.BooleanField(default=False)
    renewed_to = models.ForeignKey('self', on_delete=models.SET_NULL, null=True, blank=True, related_name='renewals')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'employee_contracts'
        ordering = ['-end_date']
        indexes = [
            # Contract-expiry alerts scan this range on every dashboard load.
            models.Index(fields=['end_date'], name='empcontract_end_idx'),
        ]

    def __str__(self):
        return f"{self.employee.employee_code} - {self.contract_number or 'Contract'}"


class EmployeeTransfer(models.Model):
    """Promotion / transfer / designation-change history.

    The current position stays on `Employee`; every change is appended here so
    a past record is never overwritten.
    """
    TRANSFER_TYPES = [
        ('Promotion', 'Promotion'), ('Transfer', 'Transfer'),
        ('Designation Change', 'Designation Change'), ('Department Change', 'Department Change'),
        ('Demotion', 'Demotion'), ('Salary Revision', 'Salary Revision'),
    ]
    employee = models.ForeignKey(Employee, on_delete=models.CASCADE, related_name='transfers')
    transfer_type = models.CharField(max_length=30, choices=TRANSFER_TYPES)
    previous_designation = models.ForeignKey(Designation, on_delete=models.SET_NULL, null=True, blank=True, related_name='transfers_from')
    new_designation = models.ForeignKey(Designation, on_delete=models.SET_NULL, null=True, blank=True, related_name='transfers_to')
    previous_department = models.ForeignKey(Department, on_delete=models.SET_NULL, null=True, blank=True, related_name='transfers_from')
    new_department = models.ForeignKey(Department, on_delete=models.SET_NULL, null=True, blank=True, related_name='transfers_to')
    effective_date = models.DateField()
    effective_date_bs = models.CharField(max_length=20, blank=True)
    reason = models.TextField(blank=True)
    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='hr_approved_transfers')
    remarks = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'employee_transfers'
        ordering = ['-effective_date']

    def __str__(self):
        return f"{self.employee.employee_code} - {self.transfer_type}"


class ExitType(models.Model):
    name = models.CharField(max_length=100, unique=True)
    code = models.CharField(max_length=20, unique=True)
    requires_clearance = models.BooleanField(default=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'exit_types'
        ordering = ['name']

    def __str__(self):
        return self.name


class EmployeeExit(models.Model):
    employee = models.OneToOneField(Employee, on_delete=models.PROTECT, related_name='exit_record')
    exit_type = models.ForeignKey(ExitType, on_delete=models.PROTECT)
    last_working_date = models.DateField()
    last_working_date_bs = models.CharField(max_length=20, blank=True)
    notice_date = models.DateField(null=True, blank=True)
    reason = models.TextField(blank=True)
    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='hr_approved_exits')
    final_settlement = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    settlement_paid = models.BooleanField(default=False)
    remarks = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'employee_exits'
        ordering = ['-last_working_date']

    def __str__(self):
        return f"{self.employee.employee_code} - {self.exit_type}"


class ClearanceRecord(models.Model):
    exit_record = models.ForeignKey(EmployeeExit, on_delete=models.CASCADE, related_name='clearances')
    department = models.CharField(max_length=100, blank=True, help_text='Library, Finance, IT …')
    responsible_person = models.CharField(max_length=150, blank=True)
    status = models.CharField(max_length=20, choices=[
        ('Pending', 'Pending'), ('Cleared', 'Cleared'), ('Not Required', 'Not Required'),
    ], default='Pending')
    cleared_date = models.DateField(null=True, blank=True)
    remarks = models.TextField(blank=True)

    class Meta:
        db_table = 'clearance_records'
        ordering = ['department']

    def __str__(self):
        return f"{self.exit_record.employee.employee_code} - {self.department}"


class Asset(models.Model):
    name = models.CharField(max_length=150)
    asset_code = models.CharField(max_length=40, unique=True)
    category = models.CharField(max_length=50, blank=True, help_text='Laptop, Mobile, ID Card, Keys …')
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'hr_assets'
        ordering = ['name']

    def __str__(self):
        return f"{self.asset_code} - {self.name}"


class AssetAssignment(models.Model):
    CONDITION_CHOICES = [
        ('Good', 'Good'), ('Fair', 'Fair'), ('Damaged', 'Damaged'),
        ('Lost', 'Lost'), ('Under Repair', 'Under Repair'),
    ]
    asset = models.ForeignKey(Asset, on_delete=models.PROTECT, related_name='assignments')
    employee = models.ForeignKey(Employee, on_delete=models.CASCADE, related_name='asset_assignments')
    assigned_date = models.DateField(null=True, blank=True)
    condition_on_assign = models.CharField(max_length=20, choices=CONDITION_CHOICES, default='Good')
    expected_return_date = models.DateField(null=True, blank=True)
    returned_date = models.DateField(null=True, blank=True)
    condition_on_return = models.CharField(max_length=20, choices=CONDITION_CHOICES, blank=True)
    remarks = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'asset_assignments'
        ordering = ['-assigned_date']

    def save(self, *args, **kwargs):
        if self.assigned_date is None:
            self.assigned_date = timezone.localdate()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.asset.asset_code} -> {self.employee.employee_code}"


class LeaveBalance(models.Model):
    employee = models.ForeignKey(Employee, on_delete=models.CASCADE, related_name='leave_balances')
    leave_type = models.ForeignKey(LeaveType, on_delete=models.CASCADE)
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE, null=True, blank=True, related_name='leave_balances')
    year = models.PositiveIntegerField(null=True, blank=True, help_text='Calendar year when no academic year is set')
    entitled_days = models.DecimalField(max_digits=6, decimal_places=2, default=0)
    carried_forward = models.DecimalField(max_digits=6, decimal_places=2, default=0)
    used_days = models.DecimalField(max_digits=6, decimal_places=2, default=0)
    pending_days = models.DecimalField(max_digits=6, decimal_places=2, default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'leave_balances'
        unique_together = ['employee', 'leave_type', 'academic_year', 'year']
        ordering = ['leave_type__name']

    @property
    def remaining_days(self):
        return self.entitled_days + self.carried_forward - self.used_days

    def __str__(self):
        return f"{self.employee.employee_code} - {self.leave_type}"


class HRSetting(models.Model):
    """Singleton-ish configuration row for the Staff Management module."""
    SINGLETON_ID = 1

    id = models.PositiveSmallIntegerField(primary_key=True, default=SINGLETON_ID, editable=False)
    staff_id_prefix = models.CharField(max_length=20, default='LAS-STAFF')
    staff_id_padding = models.PositiveIntegerField(default=4)
    contract_expiry_alert_days = models.PositiveIntegerField(default=30)
    document_expiry_alert_days = models.PositiveIntegerField(default=30)
    license_expiry_alert_days = models.PositiveIntegerField(default=30)
    allow_code_reuse = models.BooleanField(default=False, help_text='Never reuse an employee code after exit')

    # --- payroll deduction policy ---
    # How one day's pay is worked out when someone is absent. Kept as a setting
    # rather than hard-coded because schools genuinely disagree: some divide by
    # the days actually worked that month, some by the calendar month, and the
    # amount taken off a teacher differs by a third between those choices.
    DAILY_SALARY_METHOD_CHOICES = [
        ('working_days', 'Monthly salary / working days that month'),
        ('calendar_days', 'Monthly salary / days in the month'),
        ('fixed_30', 'Monthly salary / 30'),
        ('custom', 'Monthly salary / a divisor set below'),
    ]
    daily_salary_method = models.CharField(
        max_length=20, choices=DAILY_SALARY_METHOD_CHOICES, default='working_days')
    custom_daily_divisor = models.DecimalField(
        max_digits=5, decimal_places=2, default=26,
        help_text='Used when the daily salary method is "custom".')
    late_policy_mode = models.CharField(
        max_length=16, default='slab',
        choices=[('none', 'No deduction'), ('slab', 'Fixed amount per late band'),
                 ('count_as_absent', 'N late marks count as one absent day')])
    late_slab_rules = models.JSONField(
        default=list, blank=True,
        help_text='Bands for the slab policy. from_minutes is the start of the band, '
                  'inclusive; to_minutes is its end. e.g. '
                  '[{"from_minutes":11,"to_minutes":30,"amount":50},'
                  '{"from_minutes":31,"to_minutes":60,"amount":100}]')
    late_threshold_minutes = models.PositiveSmallIntegerField(
        default=8 * 60,
        help_text='When the school day counts as starting, in minutes after midnight. '
                  '480 = 08:00. Anything checked in after this is late by the '
                  'difference.')
    late_marks_per_absent = models.PositiveIntegerField(
        default=3, help_text='For the count-as-absent policy: this many late marks = one absent day.')

    # A run that would leave someone with a negative net has to stop. Left
    # unguarded, a large loan installment against a small salary produces a
    # negative number that reads as a debt the school owes the employee.
    prevent_negative_salary = models.BooleanField(default=True)
    allow_negative_override = models.BooleanField(
        default=False, help_text='Let an admin force a run through despite a negative net.')

    # --- deduction governance ---
    # A fine typed in this morning has not been agreed with anyone, while a PF
    # percentage or a loan installment has. Requiring sign-off on the first and
    # not the second is what stops an accountant quietly docking a teacher's pay
    # — and what lets a typo be fixed without waiting for the principal.
    require_deduction_approval = models.BooleanField(
        default=False,
        help_text='Hand-entered deductions stay Pending until a second person approves them.')
    require_loan_approval = models.BooleanField(
        default=False,
        help_text='Loan installments stay Pending until approved each month.')

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'hr_settings'

    def save(self, *args, **kwargs):
        self.pk = self.SINGLETON_ID
        super().save(*args, **kwargs)

    @classmethod
    def load(cls):
        obj, _ = cls.objects.get_or_create(pk=cls.SINGLETON_ID)
        return obj

    def __str__(self):
        return 'HR Settings'


class StaffDeduction(models.Model):
    """One staff member's ongoing deduction — their half of "who owes what".

    Separate from the catalogue because the rule and the person differ: a
    deduction type says *what* may be deducted and *how* it is worked out,
    this says *this person* has it, from when, and at what rate. Without the
    split there is nowhere to record that one teacher has insurance and her
    colleague does not, and no way to stop a recovered loan next year.
    """

    employee = models.ForeignKey('hr.Employee', on_delete=models.CASCADE, related_name='staff_deductions')
    deduction = models.ForeignKey('hr.Deduction', on_delete=models.PROTECT, related_name='assignments')
    academic_year = models.ForeignKey(
        'students.AcademicYear', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='staff_deductions',
        help_text='Leave blank to apply in every session until it is switched off.',
    )
    effective_from = models.DateField(
        null=True, blank=True, help_text='Starts being recovered from this date.')

    # Fixed or percentage; mirrors the catalogue but may differ per person.
    is_percentage = models.BooleanField(default=False)
    amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    rate = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    calculation_base = models.CharField(
        max_length=20, choices=Deduction.CALCULATION_BASE_CHOICES, default='fixed', blank=True)

    is_active = models.BooleanField(default=True)
    reason = models.TextField(blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
                                   null=True, blank=True, related_name='staff_deductions')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'staff_deductions'
        ordering = ['employee__employee_code', 'deduction__name']
        unique_together = ['employee', 'deduction', 'academic_year']
        verbose_name = 'Staff Deduction'
        verbose_name_plural = 'Staff Deductions'

    def __str__(self):
        return f'{self.employee} — {self.deduction}'


class PayrollDeduction(models.Model):
    """One actual deduction line on one month's payslip.

    This is the row that makes a payroll reproducible. The rule says how much
    *should* come off; this says how much *did*, for that month, against that
    staff member — so a payslip printed in November can still be explained in
    March, and a disputed deduction can be traced to the person who entered it
    and who approved it.

    `label` is a snapshot of the heading on purpose: renaming "Provident Fund"
    to "PF" later must not silently rewrite last year's payslips.
    """

    SOURCE_CHOICES = [
        ('statutory', 'Statutory — from the salary structure'),
        ('recurring', 'Recurring — staff assignment'),
        ('automatic', 'Automatic — attendance / leave rule'),
        ('loan', 'Loan installment'),
        ('advance', 'Advance recovery'),
        ('manual', 'Manual'),
    ]
    STATUS_CHOICES = [
        ('Pending', 'Pending'),
        ('Approved', 'Approved'),
        ('Rejected', 'Rejected'),
        ('Applied', 'Applied to a paid slip'),
    ]
    # Money is only actually off the salary once a line is one of these two.
    # `Pending` is a suggestion nobody has signed off yet and `Rejected` was
    # turned down, so neither may count towards what a loan or advance still
    # owes - otherwise a rejected installment would shrink the balance forever
    # and the ledger would drift away from the bank.
    SETTLED_STATUSES = ['Approved', 'Applied']

    # Null while the accountant is still entering it — a fine is typed in
    # against a month before that month's payslip necessarily exists. The line
    # is claimed by the payslip as soon as payroll runs for that month.
    payslip = models.ForeignKey('hr.Payslip', on_delete=models.CASCADE,
                                null=True, blank=True, related_name='deduction_lines')
    employee = models.ForeignKey('hr.Employee', on_delete=models.CASCADE, related_name='payroll_deductions')
    deduction = models.ForeignKey('hr.Deduction', on_delete=models.SET_NULL, null=True, blank=True,
                                  related_name='payroll_lines')
    label = models.CharField(max_length=150)
    amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    source = models.CharField(max_length=12, choices=SOURCE_CHOICES, default='manual', db_index=True)
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='Approved', db_index=True)
    # What produced it — a loan id, an advance id, a leave request id.
    reference = models.CharField(max_length=60, blank=True, db_index=True)
    reason = models.TextField(blank=True)
    year = models.IntegerField(help_text='BS year')
    month = models.IntegerField(help_text='BS month 1-12')

    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
                                    null=True, blank=True, related_name='approved_payroll_deductions')
    approved_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
                                   null=True, blank=True, related_name='payroll_deductions')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'payroll_deductions'
        ordering = ['-year', '-month', 'id']
        indexes = [
            models.Index(fields=['employee', 'year', 'month']),
            models.Index(fields=['payslip']),
            models.Index(fields=['source', 'reference']),
        ]
        verbose_name = 'Payroll Deduction'
        verbose_name_plural = 'Payroll Deductions'

    @classmethod
    def settled(cls):
        """Lines whose money has genuinely been taken off a salary.

        Everything downstream of a deduction line - the loan balance, the
        advance balance, the payslip total - should read the money as leaving
        only here, so one rule decides it for all of them.
        """
        return cls.objects.filter(status__in=cls.SETTLED_STATUSES)

    def __str__(self):
        return f'{self.employee} {self.label} {self.amount} ({self.month}/{self.year})'


class StaffLoan(models.Model):
    """Money lent to a staff member, recovered a slice at a time.

    Kept apart from a manual deduction on purpose. A loan has a balance the
    school is owed, and installments that have to stop when it runs out. Typed
    in as a deduction each month it would be a guess; the ledger is the truth.
    """

    STATUS_CHOICES = [
        ('Active', 'Active'),
        ('Closed', 'Closed'),
        ('Cancelled', 'Cancelled'),
        ('WrittenOff', 'Written Off'),
    ]

    employee = models.ForeignKey('hr.Employee', on_delete=models.CASCADE, related_name='staff_loans')
    principal = models.DecimalField(max_digits=12, decimal_places=2)
    monthly_installment = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    total_installments = models.PositiveIntegerField(default=0)
    installments_done = models.PositiveIntegerField(default=0)

    # The first payroll that recovers an installment, on the BS calendar the
    # payslips use, so "which month does this loan start" is unambiguous.
    start_year = models.IntegerField(help_text='BS year')
    start_month = models.IntegerField(help_text='BS month 1-12')

    disbursed_on = models.DateField(null=True, blank=True)
    disbursed_on_bs = models.CharField(max_length=20, blank=True)
    status = models.CharField(max_length=12, choices=STATUS_CHOICES, default='Active', db_index=True)
    reason = models.TextField(blank=True)
    remarks = models.TextField(blank=True)

    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
                                   null=True, blank=True, related_name='staff_loans')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'staff_loans'
        ordering = ['-start_year', '-start_month', '-id']
        verbose_name = 'Staff Loan'
        verbose_name_plural = 'Staff Loans'

    @property
    def recovered(self):
        """Total already taken off salary, straight from the payslip lines.

        Only settled lines count. A Pending installment is waiting for a
        signature and a Rejected one was turned down; treating either as
        recovered would quietly shrink the balance the school is owed.
        """
        return sum((d.amount for d in PayrollDeduction.settled().filter(
            source='loan', reference=str(self.id))), Decimal('0.00'))

    @property
    def balance(self):
        return max(Decimal('0.00'), Decimal(self.principal or 0) - self.recovered)

    @property
    def installments_settled(self):
        """How many installments have actually been collected."""
        return PayrollDeduction.settled().filter(
            source='loan', reference=str(self.id)).count()

    def __str__(self):
        return f'{self.employee} loan {self.principal} (balance {self.balance})'


class PaymentBatch(models.Model):
    """One salary release run.

    A batch is the accountant's single action - "paid 15 staff, 37 salary
    months, Rs. 1,040,000 on Bhadra 31" - while the rows inside it stay
    individual. Storing it this way gives a tidy report for the books without
    losing the per-teacher, per-month record the payslips depend on.
    """
    STATUS_CHOICES = [('Paid', 'Paid'), ('Cancelled', 'Cancelled')]

    batch_no = models.CharField(max_length=30, unique=True)
    payment_date = models.DateField()
    payment_date_bs = models.CharField(max_length=20, blank=True)
    payment_mode = models.CharField(
        max_length=20,
        choices=[('cash', 'Cash'), ('cheque', 'Cheque'), ('bank_transfer', 'Bank Transfer'),
                 ('mobile_wallet', 'Mobile Wallet'), ('other', 'Other')],
        default='cash',
    )
    transaction_id = models.CharField(max_length=80, blank=True)
    remarks = models.TextField(blank=True)
    status = models.CharField(max_length=15, choices=STATUS_CHOICES, default='Paid')

    # Cached totals, so a batch report never has to re-add the rows.
    total_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    employee_count = models.IntegerField(default=0)
    item_count = models.IntegerField(default=0)
    months = models.CharField(max_length=120, blank=True,
                              help_text='Human readable list of the months in this run')

    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
                                   null=True, blank=True, related_name='salary_batches')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'payment_batches'
        ordering = ['-payment_date', '-id']

    def save(self, *args, **kwargs):
        if not self.batch_no:
            year = self.payment_date.strftime('%Y') if self.payment_date else '0000'
            last = PaymentBatch.objects.filter(batch_no__startswith=f'PAY-{year}').order_by('id').last()
            n = int(last.batch_no.split('-')[-1]) + 1 if last else 1
            self.batch_no = f'PAY-{year}-{n:05d}'
        super().save(*args, **kwargs)

    def __str__(self):
        return self.batch_no


class PaymentTransaction(models.Model):
    """One salary month settled inside a batch.

    A teacher paid for three months produces three of these, all sharing one
    batch. This is the row the ledger and the outstanding report read.
    """
    batch = models.ForeignKey(PaymentBatch, on_delete=models.CASCADE, related_name='transactions')
    payslip = models.ForeignKey(Payslip, on_delete=models.CASCADE, related_name='payments')
    employee = models.ForeignKey('hr.Employee', on_delete=models.CASCADE, related_name='salary_payments')
    year = models.IntegerField()
    month = models.IntegerField(help_text='1-12')
    amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)

    class Meta:
        db_table = 'payment_transactions'
        ordering = ['year', 'month', 'employee_id']
        constraints = [
            # A payslip can only ever be settled once, no matter how many
            # batches someone tries to push it through.
            models.UniqueConstraint(fields=['payslip'], name='uniq_payslip_payment'),
        ]

    def __str__(self):
        return f'{self.batch.batch_no} / {self.employee.full_name} / {self.month}-{self.year}'


class SalaryAdvance(models.Model):
    """Money paid out before the month it belongs to.

    An advance is deliberately *not* a payslip. Marking a future month "Paid"
    would make the salary register lie - the month never actually ran. Instead
    the advance stands on its own, names the month it will settle against, and
    is linked to the batch that eventually paid that month, so the ledger can
    show both legs.
    """
    STATUS_CHOICES = [('Pending', 'Pending'), ('Settled', 'Settled'), ('Cancelled', 'Cancelled')]

    employee = models.ForeignKey('hr.Employee', on_delete=models.CASCADE, related_name='salary_advances')
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    # The salary month this advance is meant to cover.
    adjustment_month = models.IntegerField(help_text='Month it settles against (1-12)')
    adjustment_year = models.IntegerField(help_text='Year it settles against')

    paid_date = models.DateField()
    paid_date_bs = models.CharField(max_length=20, blank=True)
    payment_mode = models.CharField(
        max_length=20,
        choices=[('cash', 'Cash'), ('cheque', 'Cheque'), ('bank_transfer', 'Bank Transfer'),
                 ('mobile_wallet', 'Mobile Wallet'), ('other', 'Other')],
        default='cash',
    )
    transaction_id = models.CharField(max_length=80, blank=True)
    remarks = models.TextField(blank=True)
    status = models.CharField(max_length=15, choices=STATUS_CHOICES, default='Pending')

    # How the money comes back. Zero means the original behaviour: the whole
    # advance is settled the moment the month it was taken for is paid. A
    # recovery plan spreads it instead, which is what a school actually does
    # when it lets someone borrow against next month's salary.
    monthly_recovery = models.DecimalField(
        max_digits=12, decimal_places=2, default=0,
        help_text='Taken off each payroll until the balance is clear. 0 = settle in full at once.')
    recovery_months = models.PositiveIntegerField(
        default=0, help_text='How many payrolls the recovery is spread across.')

    # Filled in when the month it covers is actually paid.
    settled_by_batch = models.ForeignKey(PaymentBatch, on_delete=models.SET_NULL,
                                         null=True, blank=True, related_name='settled_advances')
    settled_date = models.DateField(null=True, blank=True)

    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
                                   null=True, blank=True, related_name='salary_advances')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'salary_advances'
        ordering = ['-paid_date', '-id']

    def __str__(self):
        return f'{self.employee.full_name} advance {self.amount} for {self.adjustment_month}/{self.adjustment_year}'

    @property
    def recovered(self):
        """Taken off salary so far, from the payslip lines that reference it.

        Only settled lines count - an unapproved recovery plan is not money that
        has left the school yet.
        """
        return sum((d.amount for d in PayrollDeduction.settled().filter(
            source='advance', reference=str(self.id))), Decimal('0.00'))

    @property
    def balance(self):
        return max(Decimal('0.00'), Decimal(self.amount or 0) - self.recovered)
