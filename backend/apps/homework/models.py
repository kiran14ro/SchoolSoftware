from django.conf import settings
from django.db import models

from apps.students.models import AcademicYear, ClassRoom, Section, Student


class Homework(models.Model):
    """One task a teacher sets for a class (optionally one section).

    The audience is decided by class + section at creation time; students
    matching either are the ones who receive it and get a notification.
    """

    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, default='')
    subject = models.CharField(max_length=100, blank=True, default='')
    academic_year = models.ForeignKey(
        AcademicYear, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='homeworks',
    )
    class_room = models.ForeignKey(ClassRoom, on_delete=models.CASCADE, related_name='homeworks')
    section = models.ForeignKey(
        Section, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='homeworks', help_text='Blank means every section of the class.',
    )
    due_date = models.DateField(null=True, blank=True)
    photo = models.ImageField(upload_to='homework/%Y/%m/', null=True, blank=True)
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='homeworks_created',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'homeworks'
        ordering = ['-created_at']

    def __str__(self):
        return self.title

    @property
    def audience_label(self):
        cls = self.class_room.name if self.class_room_id else '?'
        if self.section_id:
            return f"{cls} - {self.section.name}"
        return f"{cls} (all sections)"


class HomeworkSubmission(models.Model):
    """A pupil's photo of the completed task. One per homework per pupil."""

    homework = models.ForeignKey(Homework, on_delete=models.CASCADE, related_name='submissions')
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='homework_submissions')
    photo = models.ImageField(upload_to='homework/submissions/%Y/%m/')
    note = models.TextField(blank=True, default='')
    submitted_at = models.DateTimeField(auto_now_add=True)
    is_reviewed = models.BooleanField(default=False)
    teacher_remark = models.TextField(blank=True, default='')
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'homework_submissions'
        ordering = ['-submitted_at']
        unique_together = [('homework', 'student')]

    def __str__(self):
        return f"{self.homework.title} - {self.student}"
