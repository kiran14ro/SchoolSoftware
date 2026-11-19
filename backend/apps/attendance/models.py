from django.db import models
from django.conf import settings


ATTENDANCE_STATUS = [
    ('Present', 'Present'),
    ('Absent', 'Absent'),
    ('Late', 'Late'),
    ('Half-Day', 'Half-Day'),
    ('Leave', 'Leave'),
    ('Holiday', 'Holiday'),
]

LEAVE_TYPES = [
    ('Sick', 'Sick'),
    ('Casual', 'Casual'),
    ('Annual', 'Annual'),
    ('Emergency', 'Emergency'),
    ('Other', 'Other'),
]

LEAVE_STATUS = [
    ('Pending', 'Pending'),
    ('Approved', 'Approved'),
    ('Rejected', 'Rejected'),
]


class Attendance(models.Model):
    student = models.ForeignKey(
        'students.Student', on_delete=models.CASCADE,
        null=True, blank=True, related_name='attendances'
    )
    teacher = models.ForeignKey(
        'hr.Employee', on_delete=models.CASCADE,
        null=True, blank=True, related_name='teacher_attendances'
    )
    date = models.DateField()
    date_bs = models.CharField(max_length=20, blank=True)
    status = models.CharField(max_length=10, choices=ATTENDANCE_STATUS, default='Present')
    check_in = models.TimeField(null=True, blank=True)
    check_out = models.TimeField(null=True, blank=True)
    is_student = models.BooleanField(default=True)
    remarks = models.CharField(max_length=200, blank=True)
    marked_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='marked_attendances'
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'attendances'
        ordering = ['-date', 'id']
        constraints = [
            models.UniqueConstraint(fields=['student', 'date'], name='unique_student_attendance'),
            models.UniqueConstraint(fields=['teacher', 'date'], name='unique_teacher_attendance'),
        ]

    def __str__(self):
        return f"{self.student or self.teacher} - {self.date} - {self.status}"


class LeaveRequest(models.Model):
    student = models.ForeignKey(
        'students.Student', on_delete=models.CASCADE,
        null=True, blank=True, related_name='leaves'
    )
    employee = models.ForeignKey(
        'hr.Employee', on_delete=models.CASCADE,
        null=True, blank=True, related_name='employee_leaves'
    )
    leave_type = models.CharField(max_length=20, choices=LEAVE_TYPES)
    start_date = models.DateField()
    start_date_bs = models.CharField(max_length=20, blank=True)
    end_date = models.DateField()
    end_date_bs = models.CharField(max_length=20, blank=True)
    reason = models.TextField()
    status = models.CharField(max_length=10, choices=LEAVE_STATUS, default='Pending')
    # Paid or unpaid decides whether the days cost the employee anything, and
    # it is set when the leave is approved rather than when it is requested -
    # staff usually do not know at request time whether it will be paid.
    is_paid = models.BooleanField(
        default=True,
        help_text='Unpaid leave days can be recovered through the unpaid-leave payroll deduction.')
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
        null=True, blank=True, related_name='approved_leaves'
    )
    document = models.FileField(upload_to='leaves/', null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'leave_requests'
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.student or self.employee} - {self.leave_type} ({self.start_date} to {self.end_date})"


class HolidayAssignment(models.Model):
    class_room = models.ForeignKey(
        'students.ClassRoom', on_delete=models.CASCADE,
        related_name='holiday_assignments'
    )
    date = models.DateField()
    date_bs = models.CharField(max_length=20, blank=True)
    reason = models.CharField(max_length=200)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'holiday_assignments'
        unique_together = ['class_room', 'date']

    def __str__(self):
        return f"{self.class_room} - {self.date} ({self.reason})"


class AttendanceSummary(models.Model):
    student = models.ForeignKey(
        'students.Student', on_delete=models.CASCADE,
        related_name='attendance_summaries'
    )
    class_room = models.ForeignKey(
        'students.ClassRoom', on_delete=models.CASCADE,
        related_name='attendance_summaries'
    )
    exam = models.ForeignKey(
        'examination.Exam', on_delete=models.CASCADE,
        null=True, blank=True, related_name='attendance_summaries'
    )
    academic_year = models.ForeignKey(
        'students.AcademicYear', on_delete=models.CASCADE,
        null=True, blank=True, related_name='attendance_summaries'
    )
    total_days = models.PositiveIntegerField(default=0)
    present_days = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'attendance_summaries'
        unique_together = ['student', 'class_room', 'exam']
        ordering = ['student__roll_no', 'id']

    def __str__(self):
        return f"{self.student} - Total: {self.total_days}, Present: {self.present_days}"
