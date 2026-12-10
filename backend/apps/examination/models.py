from django.db import models
from django.conf import settings


class ExamType(models.Model):
    name = models.CharField(max_length=80)
    code = models.CharField(max_length=20)
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE, null=True, blank=True, related_name='exam_types', help_text='If set, this exam type is specific to this session. If blank, it is available in all sessions.')
    month = models.CharField(max_length=20, blank=True)
    order = models.IntegerField(default=0)

    class Meta:
        db_table = 'exam_types'
        ordering = ['order', 'name']
        unique_together = ['code', 'academic_year']

    def __str__(self):
        return self.name


class Exam(models.Model):
    name = models.CharField(max_length=100)
    exam_type = models.ForeignKey(ExamType, on_delete=models.CASCADE)
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE)
    class_room = models.ForeignKey('students.ClassRoom', on_delete=models.CASCADE, null=True, blank=True)
    month = models.CharField(max_length=20, blank=True)
    start_date = models.DateField()
    start_date_bs = models.CharField(max_length=20, blank=True)
    end_date = models.DateField()
    end_date_bs = models.CharField(max_length=20, blank=True)
    is_published = models.BooleanField(default=False)
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'exams'
        ordering = ['-start_date']

    def __str__(self):
        return f"{self.name} ({self.academic_year})"


class Subject(models.Model):
    CATEGORY_CHOICES = [
        ('A', 'A'),
        ('B', 'B'),
        ('C', 'C'),
        ('D', 'D'),
        ('E', 'E'),
    ]
    name = models.CharField(max_length=100)
    code = models.CharField(max_length=20, blank=True)
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE, null=True, blank=True, related_name='examination_subjects', help_text='If set, this subject is specific to this session. If blank, it is available in all sessions.')
    class_rooms = models.ManyToManyField('students.ClassRoom', blank=True, related_name='examination_subjects')
    # Which exams this subject actually sits for. The class-subject screen is
    # read per (class, exam type), so a subject mapped to a class still stays
    # invisible until it is assigned to the exam type being viewed.
    exam_types = models.ManyToManyField('examination.ExamType', blank=True, related_name='examination_subjects')
    full_marks = models.IntegerField(default=100)
    pass_marks = models.IntegerField(default=35)
    practical_marks = models.IntegerField(default=0)
    practical_pass_marks = models.IntegerField(default=0)
    credit_hours = models.DecimalField(max_digits=4, decimal_places=2, default=1)
    is_optional = models.BooleanField(default=False)
    has_practical = models.BooleanField(default=False)
    category = models.CharField(max_length=10, choices=CATEGORY_CHOICES, default='A')
    publish = models.BooleanField(default=False)
    order = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'subjects'
        ordering = ['order', 'name']
        unique_together = ['name', 'academic_year']

    def __str__(self):
        return self.name


class MarksEntry(models.Model):
    exam = models.ForeignKey(Exam, on_delete=models.CASCADE, related_name='marks_entries')
    student = models.ForeignKey('students.Student', on_delete=models.CASCADE, related_name='marks')
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name='marks')
    theory_marks = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    practical_marks = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    total_marks = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    grade = models.CharField(max_length=5, blank=True)
    grade_point = models.DecimalField(max_digits=4, decimal_places=2, null=True, blank=True)
    remarks = models.CharField(max_length=200, blank=True)
    entered_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'marks_entries'
        ordering = ['exam', 'student']
        unique_together = ['exam', 'student', 'subject']

    def calculate_grade(self):
        if self.total_marks is None or self.total_marks == 0:
            return
        subject = self.subject
        theory_full = float(subject.full_marks or 0)
        practical_full = float(subject.practical_marks or 0)
        total_full = theory_full + practical_full
        if total_full == 0:
            return

        # Check pass/fail for theory and practical separately
        theory_marks = float(self.theory_marks or 0)
        practical_marks = float(self.practical_marks or 0)
        theory_pass = float(subject.pass_marks or 0)
        practical_pass = float(subject.practical_pass_marks or 0)

        # If subject has theory component and student failed theory
        if theory_full > 0 and theory_marks < theory_pass:
            self.grade = 'NG'
            self.grade_point = 0
            return

        # If subject has practical component and student failed practical
        if practical_full > 0 and practical_marks < practical_pass:
            self.grade = 'NG'
            self.grade_point = 0
            return

        # Both passed - calculate grade from total (session-specific)
        percentage = (float(self.total_marks) / total_full) * 100
        academic_year_id = self.exam.academic_year_id if self.exam else None
        grades = Grade.objects.filter(
            models.Q(academic_year_id=academic_year_id) | models.Q(academic_year__isnull=True)
        ).order_by('-min_percentage')
        for g in grades:
            if g.min_percentage <= percentage <= g.max_percentage:
                self.grade = g.name
                self.grade_point = g.grade_point
                return
        self.grade = 'D'
        self.grade_point = 0.99

    def save(self, *args, **kwargs):
        t = float(self.theory_marks or 0)
        p = float(self.practical_marks or 0)
        self.total_marks = t + p
        self.calculate_grade()
        # Django's update_or_create() calls save(update_fields=<only the
        # defaults keys>). Without adding these computed fields, total_marks
        # and grade are recalculated in memory but never written - leaving
        # every imported entry with a stale total and "NG".
        update_fields = kwargs.get('update_fields')
        if update_fields is not None:
            kwargs['update_fields'] = set(update_fields) | {'total_marks', 'grade', 'grade_point'}
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.student} - {self.subject} - {self.total_marks}"


class Grade(models.Model):
    name = models.CharField(max_length=20)
    min_percentage = models.DecimalField(max_digits=5, decimal_places=2)
    max_percentage = models.DecimalField(max_digits=5, decimal_places=2)
    grade_point = models.DecimalField(max_digits=4, decimal_places=2)
    description = models.CharField(max_length=100, blank=True)
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE, null=True, blank=True, related_name='grades', help_text='If set, this grade is specific to this session. If blank, it is available in all sessions.')

    class Meta:
        db_table = 'grades'
        ordering = ['-grade_point']

    def __str__(self):
        return f"{self.name} ({self.grade_point})"


class ProgressCard(models.Model):
    exam = models.ForeignKey(Exam, on_delete=models.CASCADE, related_name='progress_cards')
    student = models.ForeignKey('students.Student', on_delete=models.CASCADE, related_name='progress_cards')
    total_marks_obtained = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    total_full_marks = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    percentage = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    grade = models.CharField(max_length=5, blank=True)
    grade_point = models.DecimalField(max_digits=4, decimal_places=2, null=True, blank=True)
    rank = models.IntegerField(null=True, blank=True)
    gpa = models.DecimalField(max_digits=4, decimal_places=2, null=True, blank=True)
    failed_subjects = models.TextField(blank=True, help_text='Comma-separated list of failed required subject names')
    remarks = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'progress_cards'
        unique_together = ['exam', 'student']

    def __str__(self):
        return f"{self.student} - {self.exam}: {self.percentage}%"


class Remark(models.Model):
    # student/exam are optional: a remark with no student is a percentage-band
    # remark that flows into every matching student's report card automatically.
    student = models.ForeignKey('students.Student', on_delete=models.CASCADE, related_name='remarks', null=True, blank=True)
    exam = models.ForeignKey(Exam, on_delete=models.CASCADE, related_name='remarks', null=True, blank=True)
    gpa = models.DecimalField(max_digits=4, decimal_places=2, null=True, blank=True, help_text='GPA captured from the grade scale at the time of writing the remark')
    percentage = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    grade = models.CharField(max_length=20, blank=True)
    academic_performance = models.TextField(blank=True)
    discipline = models.TextField(blank=True)
    behaviour = models.TextField(blank=True)
    leadership = models.TextField(blank=True)
    creativity = models.TextField(blank=True)
    communication = models.TextField(blank=True)
    homework = models.TextField(blank=True)
    participation = models.TextField(blank=True)
    attendance_comment = models.TextField(blank=True)
    improvement_areas = models.TextField(blank=True)
    strengths = models.TextField(blank=True)
    final_remark = models.TextField(blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'remarks'
        unique_together = ['student', 'exam']

    def __str__(self):
        return f"Remark: {self.student} - {self.exam}"


class ExtraSubjectMark(models.Model):
    student = models.ForeignKey('students.Student', on_delete=models.CASCADE, related_name='extra_subject_marks')
    exam = models.ForeignKey(Exam, on_delete=models.CASCADE, related_name='extra_subject_marks')
    subject_name = models.CharField(max_length=100)
    teacher = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='extra_subject_taught')
    full_marks = models.DecimalField(max_digits=6, decimal_places=2, default=100)
    obtained_marks = models.DecimalField(max_digits=6, decimal_places=2, default=0)
    grade = models.CharField(max_length=5, blank=True)
    grade_point = models.DecimalField(max_digits=4, decimal_places=2, null=True, blank=True)
    include_in_gpa = models.BooleanField(default=True)
    status = models.CharField(max_length=20, choices=[('active', 'Active'), ('inactive', 'Inactive')], default='active')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'extra_subject_marks'

    def __str__(self):
        return f"{self.student} - {self.subject_name}"


class ExamRoutine(models.Model):
    exam = models.ForeignKey(Exam, on_delete=models.CASCADE, related_name='routines')
    class_room = models.ForeignKey('students.ClassRoom', on_delete=models.CASCADE, related_name='exam_routines')
    section = models.ForeignKey('students.Section', on_delete=models.SET_NULL, null=True, blank=True, related_name='exam_routines')
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name='exam_routines')
    exam_date = models.DateField()
    start_time = models.TimeField()
    end_time = models.TimeField()
    full_marks_theory = models.DecimalField(max_digits=6, decimal_places=2, default=75)
    full_marks_practical = models.DecimalField(max_digits=6, decimal_places=2, default=0)
    pass_marks_theory = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    pass_marks_practical = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    hall = models.CharField(max_length=50, blank=True)
    room_no = models.CharField(max_length=20, blank=True)
    invigilator = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='invigilated_exams')
    instructions = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'exam_routines'
        ordering = ['exam_date', 'start_time']

    def __str__(self):
        return f"{self.exam} - {self.subject} on {self.exam_date}"


class ClassRoutine(models.Model):
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE, null=True, blank=True, related_name='class_routines', help_text='If set, this routine is specific to this session. If blank, it is available in all sessions.')
    class_room = models.ForeignKey('students.ClassRoom', on_delete=models.CASCADE, related_name='class_routines')
    section = models.ForeignKey('students.Section', on_delete=models.SET_NULL, null=True, blank=True, related_name='class_routines')
    day = models.CharField(max_length=15, choices=[
        ('Sunday', 'Sunday'), ('Monday', 'Monday'), ('Tuesday', 'Tuesday'),
        ('Wednesday', 'Wednesday'), ('Thursday', 'Thursday'), ('Friday', 'Friday'),
        ('Saturday', 'Saturday'),
    ])
    period_number = models.PositiveSmallIntegerField()
    start_time = models.TimeField()
    end_time = models.TimeField()
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name='class_routines')
    teacher = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='class_routine_teaching')
    room_no = models.CharField(max_length=20, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'class_routines'
        ordering = ['class_room', 'day', 'period_number']
        unique_together = ['academic_year', 'class_room', 'day', 'period_number']

    def __str__(self):
        return f"{self.class_room} - {self.day} P{self.period_number}: {self.subject}"


class CASActivity(models.Model):
    ACTIVITY_TYPES = [
        ('homework', 'Homework'), ('project', 'Project Work'),
        ('participation', 'Class Participation'), ('presentation', 'Presentation'),
        ('lab', 'Lab Work'), ('practical', 'Practical'),
        ('assignment', 'Assignment'), ('behaviour', 'Behaviour'),
        ('discipline', 'Discipline'), ('leadership', 'Leadership'),
        ('creativity', 'Creativity'), ('sports', 'Sports'),
        ('arts', 'Arts'), ('attendance', 'Attendance'),
    ]
    exam = models.ForeignKey(Exam, on_delete=models.CASCADE, related_name='cas_activities')
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name='cas_activities')
    title = models.CharField(max_length=200)
    activity_type = models.CharField(max_length=20, choices=ACTIVITY_TYPES)
    max_marks = models.DecimalField(max_digits=6, decimal_places=2, default=100)
    weight = models.DecimalField(max_digits=5, decimal_places=2, default=1)
    date = models.DateField(null=True, blank=True)
    order = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'cas_activities'
        ordering = ['order', 'date']

    def __str__(self):
        return f"{self.title} ({self.activity_type})"


class CASMark(models.Model):
    activity = models.ForeignKey(CASActivity, on_delete=models.CASCADE, related_name='marks')
    student = models.ForeignKey('students.Student', on_delete=models.CASCADE, related_name='cas_marks')
    obtained_marks = models.DecimalField(max_digits=6, decimal_places=2, default=0)
    remarks = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'cas_marks'
        unique_together = ['activity', 'student']

    def __str__(self):
        return f"{self.student} - {self.activity}: {self.obtained_marks}"


class Division(models.Model):
    name = models.CharField(max_length=80)
    min_percentage = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    max_percentage = models.DecimalField(max_digits=5, decimal_places=2, default=100)
    description = models.CharField(max_length=200, blank=True)
    order = models.IntegerField(default=0)
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE, null=True, blank=True, related_name='divisions', help_text='If set, this division is specific to this session. If blank, it is available in all sessions.')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'divisions'
        ordering = ['-min_percentage']

    def __str__(self):
        return f"{self.name} ({self.min_percentage}%-{self.max_percentage}%)"


class LearningEvaluation(models.Model):
    ACHIEVEMENT_LEVELS = [
        ('beginning', 'Beginning'), ('developing', 'Developing'),
        ('proficient', 'Proficient'), ('advanced', 'Advanced'),
    ]
    student = models.ForeignKey('students.Student', on_delete=models.CASCADE, related_name='learning_evaluations')
    exam = models.ForeignKey(Exam, on_delete=models.CASCADE, related_name='learning_evaluations')
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name='learning_evaluations')
    competency = models.CharField(max_length=200)
    learning_indicator = models.CharField(max_length=200, blank=True)
    achievement_level = models.CharField(max_length=20, choices=ACHIEVEMENT_LEVELS, default='developing')
    teacher_observation = models.TextField(blank=True)
    evidence = models.TextField(blank=True)
    improvement_plan = models.TextField(blank=True)
    parent_feedback = models.TextField(blank=True)
    follow_up_date = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'learning_evaluations'
        ordering = ['student', 'subject', 'competency']

    def __str__(self):
        return f"{self.student} - {self.competency}: {self.achievement_level}"


class ExamPlacement(models.Model):
    """Where a student sits in the examination, and the exam-side details
    kept with them for the session.

    One row per student per session: the symbol/roll they write under, the
    hall and seat they occupy, who invigilates them, and any note the office
    wants on the record. Class and section are always read from the student
    so a promotion or section change never leaves a stale copy here; the
    roll/symbol columns only override the profile value when filled in.
    """
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.CASCADE, related_name='exam_placements')
    student = models.ForeignKey('students.Student', on_delete=models.CASCADE, related_name='exam_placements')
    symbol_no = models.CharField(max_length=40, blank=True, help_text='Exam symbol number. Blank = use the student profile value.')
    roll_no = models.CharField(max_length=20, blank=True, help_text='Exam roll number. Blank = use the student profile value.')
    hall = models.CharField(max_length=60, blank=True, help_text='Exam hall / room the student writes in.')
    seat_no = models.CharField(max_length=20, blank=True, help_text='Seat or bench number inside the hall.')
    invigilator = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='invigilated_students')
    remarks = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'exam_placements'
        ordering = ['id']
        unique_together = ['academic_year', 'student']

    def __str__(self):
        return f"{self.student} -> {self.hall or 'no hall'} {self.seat_no}".strip()


class MarkDerivationMethod(models.Model):
    """How a subject's final mark is derived (theory+practical, weighted, ...).

    Only one method is active at a time; `save()` enforces that so the
    result compiler never has to guess which formula wins.
    """
    name = models.CharField(max_length=100)
    formula = models.CharField(max_length=255, blank=True)
    is_active = models.BooleanField(default=False)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = 'mark_derivation_methods'
        ordering = ['order', 'name']

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        if self.is_active:
            MarkDerivationMethod.objects.exclude(pk=self.pk).update(is_active=False)

    def __str__(self):
        return self.name


class EvaluationComponent(models.Model):
    """Weighted parts of a subject mark (theory, practical, project, ...)."""
    name = models.CharField(max_length=100)
    weight = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    is_active = models.BooleanField(default=True)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = 'evaluation_components'
        ordering = ['order', 'name']

    def __str__(self):
        return f"{self.name} ({self.weight}%)"


class ResultPublishSetting(models.Model):
    """Singleton row controlling what a published result shows."""
    SINGLETON_ID = 1

    id = models.PositiveSmallIntegerField(primary_key=True, default=SINGLETON_ID, editable=False)
    hide_marks = models.BooleanField(default=False)
    show_grade = models.BooleanField(default=True)
    show_rank = models.BooleanField(default=True)
    show_gpa = models.BooleanField(default=True)
    show_remarks = models.BooleanField(default=True)
    allow_parent_view = models.BooleanField(default=True)
    allow_student_view = models.BooleanField(default=True)

    class Meta:
        db_table = 'result_publish_settings'

    def __str__(self):
        return 'Result Publish Settings'

    @classmethod
    def load(cls):
        obj, _ = cls.objects.get_or_create(pk=cls.SINGLETON_ID)
        return obj


class CASTitle(models.Model):
    """Titles used by the Continuous Assessment System (Creativity, ...)."""
    name = models.CharField(max_length=100)
    icon = models.CharField(max_length=20, default='📋')
    order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = 'cas_titles'
        ordering = ['order', 'name']

    def __str__(self):
        return self.name
