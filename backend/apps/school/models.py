from django.db import models
from django.conf import settings


class SchoolProfile(models.Model):
    SCHOOL_TYPE_CHOICES = [
        ('Private', 'Private'),
        ('Public', 'Public'),
        ('Trust', 'Trust'),
    ]
    MEDIUM_CHOICES = [
        ('Nepali', 'Nepali'),
        ('English', 'English'),
        ('Both', 'Both'),
    ]
    SHIFT_CHOICES = [
        ('Morning', 'Morning'),
        ('Day', 'Day'),
        ('Both', 'Both'),
    ]

    name = models.CharField(max_length=200, default='')
    address = models.CharField(max_length=300, blank=True, default='')
    phone = models.CharField(max_length=20, blank=True, default='')
    email = models.EmailField(blank=True, default='')
    website = models.CharField(max_length=100, blank=True, default='')
    pan_no = models.CharField(max_length=30, blank=True, default='', help_text='PAN/VAT Number')
    registration_no = models.CharField(max_length=50, blank=True, default='')
    established_year = models.CharField(max_length=10, blank=True, default='')
    school_type = models.CharField(max_length=20, choices=SCHOOL_TYPE_CHOICES, blank=True, default='')
    medium = models.CharField(max_length=10, choices=MEDIUM_CHOICES, blank=True, default='')
    shift = models.CharField(max_length=10, choices=SHIFT_CHOICES, blank=True, default='')
    logo = models.ImageField(upload_to='school/', blank=True, null=True)
    water_mark = models.ImageField(upload_to='school/', blank=True, null=True)
    principal_name = models.CharField(max_length=200, blank=True, default='', help_text='Principal name shown on printed documents')
    principal_signature = models.ImageField(upload_to='school/signatures/', blank=True, null=True, help_text='Principal signature image (PNG/JPG, max 2MB)')
    vice_principal_name = models.CharField(max_length=200, blank=True, default='', help_text='Vice Principal name shown on printed documents')
    vice_principal_signature = models.ImageField(upload_to='school/signatures/', blank=True, null=True, help_text='Vice Principal signature image (PNG/JPG, max 2MB)')
    accountant_name = models.CharField(max_length=200, blank=True, default='', help_text='Accountant name shown on printed receipts')
    accountant_signature = models.ImageField(upload_to='school/signatures/', blank=True, null=True, help_text='Accountant signature image (PNG/JPG, max 2MB)')
    header_text = models.TextField(blank=True, default='')
    footer_text = models.TextField(blank=True, default='')
    receipt_footer = models.TextField(blank=True, default='')
    nepali_name = models.CharField(max_length=200, blank=True)
    nepali_address = models.CharField(max_length=300, blank=True)
    province = models.CharField(max_length=50, blank=True)
    district = models.CharField(max_length=50, blank=True)
    municipality = models.CharField(max_length=100, blank=True)
    ward_no = models.CharField(max_length=10, blank=True)
    carry_forward_dues = models.BooleanField(default=False, help_text='When enabled, unpaid dues from previous academic session are carried forward to the new session')
    receipt_numbering = models.CharField(max_length=10, choices=[
        ('session', 'Session-wise (2083-000001)'),
        ('global', 'Global (PAY-000001)'),
    ], default='session', help_text='Receipt numbering strategy: session-wise resets each year, global is continuous')

    # --- Numbering, tax, bank and print settings ---------------------------
    # These back the System Settings forms. Keeping them persisted on the
    # profile means a "Save" in the UI actually stores something (previously
    # the forms silently posted fields the serializer did not know about).
    receipt_prefix = models.CharField(max_length=20, blank=True, default='RCP')
    receipt_format = models.CharField(max_length=60, blank=True, default='{prefix}-{year}-{seq}')
    receipt_next_number = models.PositiveIntegerField(default=1)
    invoice_prefix = models.CharField(max_length=20, blank=True, default='INV')
    invoice_format = models.CharField(max_length=60, blank=True, default='{prefix}-{year}-{seq}')
    invoice_next_number = models.PositiveIntegerField(default=1)
    tax_name = models.CharField(max_length=40, blank=True, default='VAT')
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    tax_enabled = models.BooleanField(default=False)
    school_bank_name = models.CharField(max_length=120, blank=True, default='')
    school_account_name = models.CharField(max_length=120, blank=True, default='')
    school_account_no = models.CharField(max_length=60, blank=True, default='')
    school_branch = models.CharField(max_length=120, blank=True, default='')
    school_swift_code = models.CharField(max_length=30, blank=True, default='')
    print_header = models.TextField(blank=True, default='')
    print_footer = models.TextField(blank=True, default='')
    paper_size = models.CharField(max_length=10, blank=True, default='A4')

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'school_profile'

    def __str__(self):
        return self.name


class FiscalYear(models.Model):
    name = models.CharField(max_length=20, unique=True)
    start_date = models.DateField(null=True, blank=True)
    start_date_bs = models.CharField(max_length=20, blank=True, default='')
    end_date = models.DateField(null=True, blank=True)
    end_date_bs = models.CharField(max_length=20, blank=True, default='')
    is_current = models.BooleanField(default=False)
    is_closed = models.BooleanField(default=False, help_text='When closed, no new income/expense/voucher may be posted into this fiscal year')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'fiscal_years'
        ordering = ['-start_date']

    def save(self, *args, **kwargs):
        if self.is_current:
            FiscalYear.objects.filter(is_current=True).exclude(pk=self.pk).update(is_current=False)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class Holiday(models.Model):
    name = models.CharField(max_length=100)
    date = models.DateField(null=True, blank=True)
    date_bs = models.CharField(max_length=20, blank=True, default='')
    is_optional = models.BooleanField(default=False)
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'holidays'
        ordering = ['date']

    def __str__(self):
        return f"{self.name} ({self.date})"


class WorkingDay(models.Model):
    day_name = models.CharField(max_length=20, unique=True)
    day_number = models.IntegerField(unique=True, help_text='0=Sunday, 1=Monday...6=Saturday')
    is_working = models.BooleanField(default=True)
    start_time = models.TimeField(null=True, blank=True)
    end_time = models.TimeField(null=True, blank=True)

    class Meta:
        db_table = 'working_days'
        ordering = ['day_number']

    def __str__(self):
        return self.day_name


class TimeSlot(models.Model):
    name = models.CharField(max_length=50)
    start_time = models.TimeField()
    end_time = models.TimeField()
    is_break = models.BooleanField(default=False)
    order = models.IntegerField(default=0)

    class Meta:
        db_table = 'time_slots'
        ordering = ['order']

    def __str__(self):
        return f"{self.name} ({self.start_time}-{self.end_time})"


class Session(models.Model):
    name = models.CharField(max_length=50)
    start_time = models.TimeField()
    end_time = models.TimeField()
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'sessions'

    def __str__(self):
        return self.name


class Routine(models.Model):
    DAY_CHOICES = [
        ('Sun', 'Sunday'),
        ('Mon', 'Monday'),
        ('Tue', 'Tuesday'),
        ('Wed', 'Wednesday'),
        ('Thu', 'Thursday'),
        ('Fri', 'Friday'),
        ('Sat', 'Saturday'),
    ]

    class_room = models.ForeignKey('students.ClassRoom', on_delete=models.CASCADE)
    section = models.ForeignKey('students.Section', on_delete=models.CASCADE, null=True, blank=True)
    day = models.CharField(max_length=3, choices=DAY_CHOICES)
    time_slot = models.ForeignKey(TimeSlot, on_delete=models.CASCADE)
    subject = models.CharField(max_length=100)
    teacher = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    room = models.CharField(max_length=50, blank=True)

    class Meta:
        db_table = 'routines'
        unique_together = ['class_room', 'section', 'day', 'time_slot']
        ordering = ['class_room', 'section', 'day', 'time_slot__order']

    def __str__(self):
        return f"{self.class_room} - {self.subject} ({self.day})"


class Branch(models.Model):
    name = models.CharField(max_length=200)
    address = models.CharField(max_length=500, blank=True)
    phone = models.CharField(max_length=20, blank=True)
    email = models.EmailField(blank=True)
    is_main = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name_plural = "Branches"
        ordering = ['name']

    def __str__(self):
        return self.name


class QuickAction(models.Model):
    label = models.CharField(max_length=100)
    icon = models.CharField(max_length=50, default='⭐')
    route = models.CharField(max_length=200)
    color = models.CharField(max_length=200, default='bg-gradient-to-r from-indigo-400 to-indigo-600')
    order = models.IntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'quick_actions'
        ordering = ['order', 'id']

    def __str__(self):
        return self.label
