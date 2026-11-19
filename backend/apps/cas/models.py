from django.db import models
from django.conf import settings
from django.core.validators import MinValueValidator, MaxValueValidator

from .services import to_bs


class CASTerm(models.Model):
    STATUS_CHOICES = [('active', 'Active'), ('locked', 'Locked'), ('archived', 'Archived')]
    name = models.CharField(max_length=80)
    code = models.CharField(max_length=20, blank=True)
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE, related_name='cas_terms')
    order = models.IntegerField(default=0)
    start_date = models.DateField(null=True, blank=True)
    start_date_bs = models.CharField(max_length=20, blank=True)
    end_date = models.DateField(null=True, blank=True)
    end_date_bs = models.CharField(max_length=20, blank=True)
    is_current = models.BooleanField(default=False)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='active')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'cas_terms'
        ordering = ['academic_year', 'order', 'name']
        unique_together = ['name', 'academic_year']

    def __str__(self):
        return f"{self.name} ({self.academic_year})"

    def save(self, *args, **kwargs):
        if self.is_current:
            CASTerm.objects.filter(academic_year=self.academic_year, is_current=True).exclude(pk=self.pk).update(is_current=False)
        if not self.start_date_bs and self.start_date:
            self.start_date_bs = to_bs(self.start_date)
        if not self.end_date_bs and self.end_date:
            self.end_date_bs = to_bs(self.end_date)
        super().save(*args, **kwargs)


class CASRubricLevel(models.Model):
    score = models.IntegerField(validators=[MinValueValidator(1), MaxValueValidator(10)])
    label = models.CharField(max_length=50)
    label_ne = models.CharField(max_length=80, blank=True)
    min_avg = models.DecimalField(max_digits=4, decimal_places=2)
    max_avg = models.DecimalField(max_digits=4, decimal_places=2)
    color = models.CharField(max_length=20, default='#3B82F6')
    description = models.CharField(max_length=200, blank=True)
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE, null=True, blank=True,
                                      related_name='cas_rubrics', help_text='Blank = global default for all sessions.')
    order = models.IntegerField(default=0)

    class Meta:
        db_table = 'cas_rubric_levels'
        ordering = ['score']
        unique_together = ['score', 'academic_year']

    def __str__(self):
        return f"{self.score} = {self.label}"


class LearningIndicator(models.Model):
    CATEGORY_CHOICES = [
        ('academic', 'Academic'),
        ('behaviour', 'Behaviour'),
        ('skill', 'Skill'),
    ]
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.SET_NULL, null=True, blank=True,
                                      related_name='cas_indicators', help_text='Blank = available in all sessions.')
    class_room = models.ForeignKey('students.ClassRoom', on_delete=models.CASCADE, related_name='cas_indicators')
    subject = models.ForeignKey('examination.Subject', on_delete=models.CASCADE, related_name='cas_indicators')
    indicator_code = models.CharField(max_length=30)
    indicator_name = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    category = models.CharField(max_length=20, choices=CATEGORY_CHOICES, default='academic')
    weight = models.DecimalField(max_digits=5, decimal_places=2, default=1)
    order = models.IntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'cas_learning_indicators'
        ordering = ['class_room', 'subject', 'order', 'indicator_code']
        unique_together = ['class_room', 'subject', 'indicator_code', 'academic_year']

    def __str__(self):
        return f"{self.indicator_code} - {self.indicator_name}"


class AssessmentFramework(models.Model):
    STATUS_CHOICES = [('draft', 'Draft'), ('active', 'Active'), ('locked', 'Locked')]
    name = models.CharField(max_length=120)
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE, related_name='cas_frameworks')
    class_room = models.ForeignKey('students.ClassRoom', on_delete=models.CASCADE, related_name='cas_frameworks')
    subject = models.ForeignKey('examination.Subject', on_delete=models.CASCADE, related_name='cas_frameworks')
    term = models.ForeignKey(CASTerm, on_delete=models.CASCADE, related_name='frameworks')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='active')
    calculation_note = models.CharField(max_length=255, blank=True,
        help_text='E.g. weighted average of indicators, 1-4 rubric. Kept configurable per grade/subject.')
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'cas_frameworks'
        ordering = ['-created_at']
        unique_together = ['academic_year', 'class_room', 'subject', 'term']

    def __str__(self):
        return self.name


class FrameworkItem(models.Model):
    framework = models.ForeignKey(AssessmentFramework, on_delete=models.CASCADE, related_name='items')
    indicator = models.ForeignKey(LearningIndicator, on_delete=models.CASCADE, related_name='framework_items')
    weight_override = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    order = models.IntegerField(default=0)

    class Meta:
        db_table = 'cas_framework_items'
        ordering = ['order', 'id']
        unique_together = ['framework', 'indicator']

    def __str__(self):
        return f"{self.framework} -> {self.indicator}"

    @property
    def weight(self):
        return float(self.weight_override) if self.weight_override is not None else float(self.indicator.weight or 1)


class CASBatch(models.Model):
    TYPE_CHOICES = [
        ('daily', 'Daily Assessment'), ('weekly', 'Weekly Assessment'),
        ('monthly', 'Monthly Assessment'), ('term', 'Term Assessment'),
        ('final', 'Final Assessment'),
    ]
    STATUS_CHOICES = [
        ('draft', 'Draft'), ('submitted', 'Submitted for Verification'),
        ('approved', 'Approved'), ('locked', 'Locked'),
    ]
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE, related_name='cas_batches')
    class_room = models.ForeignKey('students.ClassRoom', on_delete=models.CASCADE, related_name='cas_batches')
    section = models.ForeignKey('students.Section', on_delete=models.SET_NULL, null=True, blank=True, related_name='cas_batches')
    subject = models.ForeignKey('examination.Subject', on_delete=models.CASCADE, related_name='cas_batches')
    term = models.ForeignKey(CASTerm, on_delete=models.CASCADE, related_name='batches')
    assessment_type = models.CharField(max_length=20, choices=TYPE_CHOICES, default='term')
    assessment_date = models.DateField()
    assessment_date_bs = models.CharField(max_length=20, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='draft')
    remarks = models.CharField(max_length=255, blank=True)
    teacher = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='cas_batches')
    verified_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='cas_verified_batches')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'cas_batches'
        ordering = ['-assessment_date', '-created_at']

    def save(self, *args, **kwargs):
        if not self.assessment_date_bs and self.assessment_date:
            self.assessment_date_bs = to_bs(self.assessment_date)
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.class_room} {self.section or ''} {self.subject} {self.term} ({self.assessment_date}) [{self.status}]"


class CASAssessment(models.Model):
    batch = models.ForeignKey(CASBatch, on_delete=models.CASCADE, related_name='assessments')
    student = models.ForeignKey('students.Student', on_delete=models.CASCADE, related_name='cas_assessments')
    indicator = models.ForeignKey(LearningIndicator, on_delete=models.CASCADE, related_name='assessments')
    score = models.IntegerField(validators=[MinValueValidator(1), MaxValueValidator(4)],
        help_text='Rubric score 1-4 (configurable via CASRubricLevel).')
    remarks = models.CharField(max_length=200, blank=True)
    teacher = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'cas_assessments'
        ordering = ['batch', 'student', 'indicator']
        unique_together = ['batch', 'student', 'indicator']

    def __str__(self):
        return f"{self.student} - {self.indicator}: {self.score}"


class RemedialAssessment(models.Model):
    STATUS_CHOICES = [('planned', 'Planned'), ('completed', 'Completed')]
    student = models.ForeignKey('students.Student', on_delete=models.CASCADE, related_name='cas_remedials')
    original_assessment = models.ForeignKey(CASAssessment, on_delete=models.SET_NULL, null=True, blank=True, related_name='remedials')
    subject = models.ForeignKey('examination.Subject', on_delete=models.CASCADE, related_name='cas_remedials')
    indicator = models.ForeignKey(LearningIndicator, on_delete=models.CASCADE, related_name='remedials')
    term = models.ForeignKey(CASTerm, on_delete=models.CASCADE, related_name='remedials')
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE, related_name='cas_remedials')
    original_score = models.IntegerField(validators=[MinValueValidator(1), MaxValueValidator(4)])
    remedial_score = models.IntegerField(null=True, blank=True, validators=[MinValueValidator(1), MaxValueValidator(4)])
    remedial_date = models.DateField(null=True, blank=True)
    remedial_date_bs = models.CharField(max_length=20, blank=True)
    activity = models.CharField(max_length=255, blank=True, help_text='Remedial activity, e.g. Addition Practice')
    remarks = models.TextField(blank=True)
    teacher = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='planned')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'cas_remedial_assessments'
        ordering = ['-created_at']

    def save(self, *args, **kwargs):
        if not self.remedial_date_bs and self.remedial_date:
            self.remedial_date_bs = to_bs(self.remedial_date)
        super().save(*args, **kwargs)

    def __str__(self):
        return f"Remedial {self.student} - {self.indicator}: {self.original_score} -> {self.remedial_score}"

    @property
    def final_score(self):
        return self.remedial_score if self.remedial_score is not None else self.original_score
