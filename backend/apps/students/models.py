import re

from django.core.exceptions import ValidationError
from django.db import models
from django.conf import settings

NEPAL_PROVINCES = [
    ('1', 'Koshi'), ('2', 'Madhesh'), ('3', 'Bagmati'),
    ('4', 'Gandaki'), ('5', 'Lumbini'), ('6', 'Karnali'), ('7', 'Sudurpashchim'),
]

BLOOD_GROUP_CHOICES = [
    ('A+', 'A+'), ('A-', 'A-'), ('B+', 'B+'), ('B-', 'B-'),
    ('O+', 'O+'), ('O-', 'O-'), ('AB+', 'AB+'), ('AB-', 'AB-'),
]

GENDER_CHOICES = [('M', 'Male'), ('F', 'Female'), ('O', 'Other')]


class AcademicYear(models.Model):
    name = models.CharField(max_length=20, unique=True)
    start_date = models.DateField()
    start_date_bs = models.CharField(max_length=20, blank=True)
    end_date = models.DateField()
    end_date_bs = models.CharField(max_length=20, blank=True)
    is_current = models.BooleanField(default=False)
    fiscal_year = models.CharField(max_length=20, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'academic_years'
        ordering = ['-start_date']

    def __str__(self):
        return self.name

    def clean(self):
        """The name has to start with a four-digit year.

        Not decoration. `PaymentTransaction` builds its reference number by
        taking the part of this name before the separator, so a session called
        "invalid" produces receipt numbers like `INV-invalid-0001` and a year
        column full of prose. Both `2083/2084` and `2081-2082` are in real use,
        so the separator is left as the school typed it - only the leading year
        is required.
        """
        super().clean()
        if not re.match(r'^\s*(\d{4})\s*([/-]\s*\d{4})?\s*$', self.name or ''):
            raise ValidationError(
                f'"{self.name}" is not a session name. Write it as a year range, '
                'for example 2083/2084 or 2081-2082.')

    def save(self, *args, **kwargs):
        if self.is_current:
            AcademicYear.objects.filter(is_current=True).exclude(pk=self.pk).update(is_current=False)
        super().save(*args, **kwargs)


class ClassRoom(models.Model):
    name = models.CharField(max_length=50, unique=True)
    order = models.IntegerField(default=0)
    # Optional academic classification. Used by the Class Subject screen so
    # Faculty / Level / Program can narrow down which classes (and therefore
    # which subject lists) the user is picking from.
    faculty = models.ForeignKey('Faculty', on_delete=models.SET_NULL, null=True, blank=True,
                                related_name='classrooms')
    level = models.ForeignKey('Level', on_delete=models.SET_NULL, null=True, blank=True,
                              related_name='classrooms')
    program = models.ForeignKey('Program', on_delete=models.SET_NULL, null=True, blank=True,
                                related_name='classrooms')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'classrooms'
        ordering = ['order', 'name']

    def __str__(self):
        return self.name


class Section(models.Model):
    name = models.CharField(max_length=20)
    class_rooms = models.ManyToManyField(ClassRoom, related_name='sections', blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'sections'

    def __str__(self):
        return self.name


class Faculty(models.Model):
    name = models.CharField(max_length=80, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'faculties'
        ordering = ['name']

    def __str__(self):
        return self.name


class Level(models.Model):
    name = models.CharField(max_length=80, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'levels'
        ordering = ['name']

    def __str__(self):
        return self.name


class Program(models.Model):
    name = models.CharField(max_length=80, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'programs'
        ordering = ['name']

    def __str__(self):
        return self.name


class DocumentName(models.Model):
    name = models.CharField(max_length=80, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'document_names'
        ordering = ['name']

    def __str__(self):
        return self.name


class StudentType(models.Model):
    name = models.CharField(max_length=80, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'student_types'
        ordering = ['name']

    def __str__(self):
        return self.name


class StudentBatch(models.Model):
    name = models.CharField(max_length=50, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'student_batches'
        ordering = ['name']

    def __str__(self):
        return self.name


class StudentGroup(models.Model):
    name = models.CharField(max_length=80, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'student_groups'
        ordering = ['name']

    def __str__(self):
        return self.name


class StudentSubtype(models.Model):
    name = models.CharField(max_length=80, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'student_subtypes'
        ordering = ['name']

    def __str__(self):
        return self.name


class StudentCaste(models.Model):
    name = models.CharField(max_length=80, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'student_castes'
        ordering = ['name']

    def __str__(self):
        return self.name


class StudentHobby(models.Model):
    name = models.CharField(max_length=80, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'student_hobbies'
        ordering = ['name']

    def __str__(self):
        return self.name


class GuardianRelation(models.Model):
    name = models.CharField(max_length=80, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'guardian_relations'
        ordering = ['name']

    def __str__(self):
        return self.name


class GuardianGroup(models.Model):
    name = models.CharField(max_length=80, unique=True)
    remarks = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'guardian_groups'
        ordering = ['name']

    def __str__(self):
        return self.name


class Student(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='student')

    admission_no = models.CharField(max_length=30, unique=True)
    roll_no = models.CharField(max_length=20, blank=True)
    symbol_no = models.CharField(max_length=30, blank=True, help_text='NEB symbol number')
    registration_no = models.CharField(max_length=30, blank=True, help_text='NEB registration number')
    emis_code = models.CharField(max_length=30, blank=True, help_text='EMIS Number')

    first_name = models.CharField(max_length=80)
    middle_name = models.CharField(max_length=80, blank=True)
    last_name = models.CharField(max_length=80)
    nepali_name = models.CharField(max_length=120, blank=True)

    date_of_birth = models.DateField(null=True, blank=True)
    date_of_birth_bs = models.CharField(max_length=20, blank=True, help_text='BS format: 2065/05/12')
    gender = models.CharField(max_length=1, choices=GENDER_CHOICES, default='M')
    blood_group = models.CharField(max_length=4, choices=BLOOD_GROUP_CHOICES, blank=True)
    birth_place = models.CharField(max_length=100, blank=True)
    nationality = models.CharField(max_length=50, default='Nepali')
    religion = models.CharField(max_length=50, default='Hindu')
    caste = models.CharField(max_length=50, blank=True)
    mother_tongue = models.CharField(max_length=50, default='Nepali')

    phone = models.CharField(max_length=20, blank=True)
    email = models.EmailField(blank=True)
    address = models.CharField(max_length=200, blank=True)
    perm_province = models.CharField(max_length=20, choices=NEPAL_PROVINCES, blank=True)
    perm_district = models.CharField(max_length=50, blank=True)
    perm_municipality = models.CharField(max_length=100, blank=True)
    perm_ward_no = models.CharField(max_length=10, blank=True)

    admission_date = models.DateField(null=True, blank=True)
    admission_date_bs = models.CharField(max_length=20, blank=True)
    academic_year = models.ForeignKey(AcademicYear, on_delete=models.SET_NULL, null=True, blank=True)
    current_class = models.ForeignKey(ClassRoom, on_delete=models.SET_NULL, null=True, blank=True, related_name='students')
    section = models.ForeignKey(Section, on_delete=models.SET_NULL, null=True, blank=True, related_name='students')

    previous_school = models.CharField(max_length=200, blank=True)
    tc_no = models.CharField(max_length=50, blank=True)

    father_name = models.CharField(max_length=120, blank=True)
    father_occupation = models.CharField(max_length=80, blank=True)
    father_phone = models.CharField(max_length=20, blank=True)
    mother_name = models.CharField(max_length=120, blank=True)
    mother_occupation = models.CharField(max_length=80, blank=True)
    mother_phone = models.CharField(max_length=20, blank=True)
    guardian_name = models.CharField(max_length=120, blank=True)
    guardian_relation = models.CharField(max_length=50, blank=True)
    guardian_phone = models.CharField(max_length=20, blank=True)

    annual_income = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    photo = models.ImageField(upload_to='students/', null=True, blank=True)
    citizenship_copy = models.FileField(upload_to='students/docs/', null=True, blank=True)
    birth_cert = models.FileField(upload_to='students/docs/', null=True, blank=True)

    is_active = models.BooleanField(default=True)
    is_scholarship = models.BooleanField(default=False)
    scholarship_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    is_bus_holder = models.BooleanField(default=False, help_text='Student uses school bus transport')
    # Day scholar or resident. Kept as two independent flags rather than one
    # accommodation choice, because a student may legitimately be both a
    # hosteler and a bus user - the school decides whether to allow it, not the
    # data model.
    is_hosteler = models.BooleanField(default=False, help_text='Student lives in the school hostel')

    student_type = models.ForeignKey(StudentType, on_delete=models.SET_NULL, null=True, blank=True, related_name='students')
    batch = models.ForeignKey(StudentBatch, on_delete=models.SET_NULL, null=True, blank=True, related_name='students')
    group = models.ForeignKey(StudentGroup, on_delete=models.SET_NULL, null=True, blank=True, related_name='students')
    subtype = models.ForeignKey(StudentSubtype, on_delete=models.SET_NULL, null=True, blank=True, related_name='students')
    caste_setting = models.ForeignKey(StudentCaste, on_delete=models.SET_NULL, null=True, blank=True, related_name='students')
    hobby = models.ForeignKey(StudentHobby, on_delete=models.SET_NULL, null=True, blank=True, related_name='students')
    guardian_group = models.ForeignKey(GuardianGroup, on_delete=models.SET_NULL, null=True, blank=True, related_name='students')
    guardian_relation_setting = models.ForeignKey(GuardianRelation, on_delete=models.SET_NULL, null=True, blank=True, related_name='students')

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'students'
        ordering = ['admission_no']

    def __str__(self):
        return f"{self.admission_no} - {self.full_name}"

    @property
    def full_name(self):
        parts = [self.first_name, self.middle_name, self.last_name]
        return ' '.join(p for p in parts if p)


class Guardian(models.Model):
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='guardians')
    name = models.CharField(max_length=120)
    relation = models.CharField(max_length=50, choices=[
        ('Father', 'Father'), ('Mother', 'Mother'), ('Grandfather', 'Grandfather'),
        ('Grandmother', 'Grandmother'), ('Uncle', 'Uncle'), ('Aunt', 'Aunt'),
        ('Brother', 'Brother'), ('Sister', 'Sister'), ('Other', 'Other'),
    ])
    occupation = models.CharField(max_length=80, blank=True)
    phone = models.CharField(max_length=20)
    email = models.EmailField(blank=True)
    address = models.CharField(max_length=200, blank=True)
    is_primary = models.BooleanField(default=False)
    photo = models.ImageField(upload_to='guardians/', null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'guardians'
        ordering = ['-is_primary', 'name']

    def __str__(self):
        return f"{self.name} ({self.relation}) - {self.student}"


class StudentDocument(models.Model):
    DOC_TYPES = [
        ('birth_cert', 'Birth Certificate'),
        ('citizenship', 'Citizenship'),
        ('transcript', 'Transcript'),
        ('tc', 'Transfer Certificate'),
        ('photo', 'Photo'),
        ('medical', 'Medical Report'),
        ('other', 'Other'),
    ]
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='documents')
    document_type = models.CharField(max_length=20, choices=DOC_TYPES)
    title = models.CharField(max_length=100)
    file = models.FileField(upload_to='students/documents/')
    verified = models.BooleanField(default=False)
    remarks = models.CharField(max_length=200, blank=True)
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'student_documents'
        ordering = ['-uploaded_at']

    def __str__(self):
        return f"{self.student} - {self.title}"


class StudentMedical(models.Model):
    student = models.OneToOneField(Student, on_delete=models.CASCADE, related_name='medical')
    blood_group = models.CharField(max_length=4, blank=True)
    height = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True, help_text='in cm')
    weight = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True, help_text='in kg')
    allergies = models.TextField(blank=True)
    medical_conditions = models.TextField(blank=True)
    medications = models.TextField(blank=True)
    emergency_contact = models.CharField(max_length=100, blank=True)
    emergency_phone = models.CharField(max_length=20, blank=True)
    doctor_name = models.CharField(max_length=100, blank=True)
    doctor_phone = models.CharField(max_length=20, blank=True)
    updated_at = models.DateTimeField(auto_now=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'student_medical'

    def __str__(self):
        return f"Medical - {self.student}"


class StudentHistory(models.Model):
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='history')
    event_type = models.CharField(max_length=30, choices=[
        ('admission', 'Admission'),
        ('promotion', 'Promotion'),
        ('fee_change', 'Fee Change'),
        ('class_change', 'Class Change'),
        ('section_change', 'Section Change'),
        ('tc_issued', 'TC Issued'),
        ('scholarship', 'Scholarship'),
        ('conduct', 'Conduct Record'),
        ('achievement', 'Achievement'),
        ('incident', 'Incident'),
        ('other', 'Other'),
    ])
    description = models.TextField()
    reference_date = models.DateField()
    reference_date_bs = models.CharField(max_length=20, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'student_history'
        ordering = ['-reference_date', '-created_at']

    def __str__(self):
        return f"{self.student} - {self.event_type}: {self.description[:50]}"


class StudentPromotion(models.Model):
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='promotions')
    from_academic_year = models.ForeignKey(AcademicYear, on_delete=models.CASCADE, related_name='promotions_from')
    to_academic_year = models.ForeignKey(AcademicYear, on_delete=models.CASCADE, related_name='promotions_to')
    from_class = models.ForeignKey(ClassRoom, on_delete=models.CASCADE, related_name='promotions_from')
    to_class = models.ForeignKey(ClassRoom, on_delete=models.CASCADE, related_name='promotions_to')
    from_section = models.ForeignKey(Section, on_delete=models.SET_NULL, null=True, blank=True, related_name='promotions_from')
    to_section = models.ForeignKey(Section, on_delete=models.SET_NULL, null=True, blank=True, related_name='promotions_to')
    result = models.CharField(max_length=20, choices=[
        ('promoted', 'Promoted'),
        ('demoted', 'Demoted'),
        ('repeated', 'Repeated'),
        ('graduated', 'Graduated'),
        ('transferred', 'Transferred'),
        ('dropped', 'Dropped Out'),
    ])
    remarks = models.TextField(blank=True)
    promoted_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    promoted_date = models.DateField(auto_now_add=True)

    class Meta:
        db_table = 'student_promotions'
        ordering = ['-promoted_date']

    def __str__(self):
        return f"{self.student}: {self.from_class} → {self.to_class} ({self.result})"


class StudentAcademicRecord(models.Model):
    PROMOTION_STATUS = [
        ('active', 'Active'),
        ('promoted', 'Promoted'),
        ('repeated', 'Repeated'),
        ('graduated', 'Graduated'),
        ('transferred', 'Transferred'),
        ('inactive', 'Inactive'),
        ('dropped', 'Dropped Out'),
    ]
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='academic_records')
    academic_year = models.ForeignKey(AcademicYear, on_delete=models.CASCADE, related_name='student_records')
    class_room = models.ForeignKey(ClassRoom, on_delete=models.CASCADE, related_name='student_records')
    section = models.ForeignKey(Section, on_delete=models.SET_NULL, null=True, blank=True, related_name='student_records')
    roll_no = models.CharField(max_length=10, blank=True, default='')
    status = models.CharField(max_length=20, choices=[('active', 'Active'), ('inactive', 'Inactive')], default='active')
    promotion_status = models.CharField(max_length=20, choices=PROMOTION_STATUS, default='active')
    total_fee = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    total_paid = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    remarks = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'student_academic_records'
        unique_together = ['student', 'academic_year']
        ordering = ['-academic_year__start_date']

    def __str__(self):
        return f"{self.student} - {self.academic_year} - {self.class_room}"


class TeacherSubject(models.Model):
    teacher = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='teacher_subjects')
    subject = models.ForeignKey('examination.Subject', on_delete=models.CASCADE, related_name='teacher_subjects')
    academic_year = models.ForeignKey(AcademicYear, on_delete=models.CASCADE, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'teacher_subjects'
        unique_together = ['teacher', 'subject', 'academic_year']
        ordering = ['subject__name']

    def __str__(self):
        return f"{self.teacher} → {self.subject}"


class Scholarship(models.Model):
    SCHOLARSHIP_TYPES = [
        ('full', 'Full'),
        ('partial', 'Partial'),
        ('merit', 'Merit Based'),
        ('need', 'Need Based'),
        ('sports', 'Sports'),
        ('other', 'Other'),
    ]
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='scholarships')
    scholarship_type = models.CharField(max_length=20, choices=SCHOLARSHIP_TYPES)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    percentage = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    academic_year = models.ForeignKey(AcademicYear, on_delete=models.CASCADE)
    start_date = models.DateField()
    start_date_bs = models.CharField(max_length=20, blank=True)
    end_date = models.DateField(null=True, blank=True)
    end_date_bs = models.CharField(max_length=20, blank=True)
    is_active = models.BooleanField(default=True)
    remarks = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.student} - {self.get_scholarship_type_display()}"


class AdmissionApplication(models.Model):
    STATUS_CHOICES = [
        ('pending', 'Pending'),
        ('reviewing', 'Reviewing'),
        ('accepted', 'Accepted'),
        ('rejected', 'Rejected'),
        ('waitlisted', 'Waitlisted'),
    ]
    application_no = models.CharField(max_length=50, unique=True)
    first_name = models.CharField(max_length=100)
    middle_name = models.CharField(max_length=100, blank=True)
    last_name = models.CharField(max_length=100)
    date_of_birth = models.DateField()
    date_of_birth_bs = models.CharField(max_length=20, blank=True)
    gender = models.CharField(max_length=10, choices=[('male','Male'),('female','Female'),('other','Other')])
    phone = models.CharField(max_length=20)
    email = models.EmailField(blank=True)
    address = models.CharField(max_length=500)
    applying_for_class = models.ForeignKey(ClassRoom, on_delete=models.CASCADE)
    previous_school = models.CharField(max_length=500, blank=True)
    father_name = models.CharField(max_length=200, blank=True)
    father_phone = models.CharField(max_length=20, blank=True)
    mother_name = models.CharField(max_length=200, blank=True)
    mother_phone = models.CharField(max_length=20, blank=True)
    guardian_name = models.CharField(max_length=200, blank=True)
    guardian_phone = models.CharField(max_length=20, blank=True)
    documents = models.JSONField(default=list, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')
    remarks = models.TextField(blank=True)
    applied_date = models.DateField(auto_now_add=True)
    applied_date_bs = models.CharField(max_length=20, blank=True)
    created_by = models.ForeignKey('accounts.User', on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-applied_date']

    def __str__(self):
        return f"{self.application_no} - {self.first_name} {self.last_name}"


# ---------------------------------------------------------------------------
# Academic-year activation hook
#
# The office sets the running session once. As soon as it becomes current, the
# students, their per-session records, teacher subject links and first bills are
# aligned automatically - no second screen to remember. The work is deferred to
# on_commit so saving the year itself stays fast and a sync failure can never
# roll back the admin's change.
# ---------------------------------------------------------------------------
from django.db import transaction
from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver


@receiver(pre_save, sender=AcademicYear)
def _remember_previous_current(sender, instance, **kwargs):
    if not instance.pk:
        instance._was_current = False
        return
    instance._was_current = sender.objects.filter(pk=instance.pk, is_current=True).exists()


@receiver(post_save, sender=AcademicYear)
def _sync_when_became_current(sender, instance, created, raw=False, **kwargs):
    if raw or not instance.is_current:
        return
    if not created and getattr(instance, '_was_current', False):
        return

    def _run():
        try:
            from .year_sync import sync_academic_year
            sync_academic_year(instance)
        except Exception:
            pass

    transaction.on_commit(_run)


class ClassSubjectMapping(models.Model):
    """कक्षाको लागि कुन विषय पढाइन्छ भन्ने नक्सा (Class Subject Setup)"""
    class_room = models.ForeignKey(
        'ClassRoom', on_delete=models.CASCADE, related_name='subject_mappings'
    )
    subject = models.ForeignKey(
        'examination.Subject', on_delete=models.CASCADE, related_name='class_mappings'
    )
    exam_type = models.ForeignKey(
        'examination.ExamType', on_delete=models.CASCADE, null=True, blank=True,
        related_name='class_subject_mappings'
    )
    full_marks = models.PositiveIntegerField(default=100)
    pass_marks = models.PositiveIntegerField(default=35)
    order = models.PositiveIntegerField(default=0)
    is_optional = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'class_subject_mappings'
        unique_together = ('class_room', 'subject', 'exam_type')
        ordering = ['order', 'subject__name']

    def __str__(self):
        return f"{self.class_room.name} - {self.subject.name}"
