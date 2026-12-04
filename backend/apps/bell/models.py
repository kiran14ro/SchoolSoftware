from django.db import models
from django.utils import timezone


class BellSound(models.Model):
    SOUND_TYPE_CHOICES = [
        ('NORMAL', 'Normal Bell'),
        ('PERIOD', 'Period Bell'),
        ('BREAK', 'Break Bell'),
        ('START', 'School Start'),
        ('END', 'School End'),
        ('EMERGENCY', 'Emergency Bell'),
        ('EXAM', 'Exam Bell'),
        ('CUSTOM', 'Custom'),
    ]
    name = models.CharField(max_length=100, unique=True)
    sound_type = models.CharField(max_length=20, choices=SOUND_TYPE_CHOICES, default='NORMAL')
    # Null/blank => synthesized WebAudio tone on frontend (no file needed for defaults)
    file = models.FileField(upload_to='bell_sounds/', blank=True, null=True)
    is_default = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    default_duration = models.PositiveIntegerField(default=5, help_text='Default play duration in seconds')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'bell_sounds'
        ordering = ['name']

    def __str__(self):
        return self.name


class SpecialSchedule(models.Model):
    """Named override schedule e.g. Friday / Exam / Winter / Summer."""
    name = models.CharField(max_length=100, unique=True)
    description = models.TextField(blank=True, default='')
    is_active = models.BooleanField(default=False, help_text='When active, overrides normal schedule')
    priority = models.IntegerField(default=100, help_text='Higher wins when multiple specials active')
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'bell_special_schedules'
        ordering = ['-priority', 'name']

    def __str__(self):
        return self.name


class BellSchedule(models.Model):
    BELL_TYPE_CHOICES = [
        ('START', 'Start'),
        ('PERIOD', 'Period'),
        ('BREAK', 'Break'),
        ('END', 'End'),
        ('EMERGENCY', 'Emergency'),
        ('EXAM_START', 'Exam Start'),
        ('EXAM_END', 'Exam End'),
        ('WARNING', 'Warning'),
        ('CUSTOM', 'Custom'),
    ]
    name = models.CharField(max_length=100)
    bell_type = models.CharField(max_length=20, choices=BELL_TYPE_CHOICES, default='PERIOD')
    start_time = models.TimeField()
    end_time = models.TimeField(null=True, blank=True)
    # JSON list of weekday ints: 0=Sunday ... 6=Saturday (matches WorkingDay.day_number)
    days = models.JSONField(default=list, help_text='List of weekday ints 0=Sunday..6=Saturday')
    sound = models.ForeignKey(BellSound, on_delete=models.SET_NULL, null=True, blank=True, related_name='schedules')
    duration = models.PositiveIntegerField(default=5, help_text='Play duration in seconds')
    is_active = models.BooleanField(default=True)
    priority = models.IntegerField(default=0)
    remarks = models.TextField(blank=True, default='')
    special_schedule = models.ForeignKey(
        SpecialSchedule, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='bells', help_text='Set for special-schedule bells; null = normal schedule',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'bell_schedules'
        ordering = ['start_time', '-priority']

    def __str__(self):
        return f"{self.name} ({self.start_time})"


class BellSettings(models.Model):
    """Singleton row (pk=1)."""
    is_enabled = models.BooleanField(default=True)
    master_volume = models.PositiveIntegerField(default=80, help_text='0-100')
    default_sound = models.ForeignKey(BellSound, on_delete=models.SET_NULL, null=True, blank=True)
    default_duration = models.PositiveIntegerField(default=5)
    auto_start = models.BooleanField(default=True)
    timezone = models.CharField(max_length=50, default='Asia/Kathmandu')
    allow_duplicate_time = models.BooleanField(default=False)
    # Bell-device concept: only devices opted-in actually play audio
    require_bell_device = models.BooleanField(default=False, help_text='If True, only opted-in bell devices play audio')
    exam_mode = models.BooleanField(default=False, help_text='Future: exam-mode schedules')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'bell_settings'

    def __str__(self):
        return 'Bell Settings'


class BellExecutionLog(models.Model):
    TRIGGER_CHOICES = [
        ('AUTOMATIC', 'Automatic'),
        ('MANUAL', 'Manual'),
        ('TEST', 'Test'),
        ('EMERGENCY', 'Emergency'),
    ]
    STATUS_CHOICES = [
        ('PLAYED', 'Played'),
        ('FAILED', 'Failed'),
        ('SKIPPED_HOLIDAY', 'Skipped (Holiday)'),
        ('SKIPPED_WEEKEND', 'Skipped (Non-working day)'),
        ('SKIPPED_INACTIVE', 'Skipped (Inactive)'),
        ('SKIPPED_DUPLICATE', 'Skipped (Duplicate)'),
        ('ERROR', 'Error'),
    ]
    bell_schedule = models.ForeignKey(BellSchedule, on_delete=models.SET_NULL, null=True, blank=True, related_name='executions')
    bell_name = models.CharField(max_length=100, default='')
    scheduled_time = models.TimeField(null=True, blank=True)
    triggered_at = models.DateTimeField(auto_now_add=True)
    execution_date = models.DateField()
    trigger_type = models.CharField(max_length=20, choices=TRIGGER_CHOICES, default='AUTOMATIC')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='PLAYED')
    sound_name = models.CharField(max_length=100, blank=True, default='')
    device_id = models.CharField(max_length=100, blank=True, default='')
    remarks = models.CharField(max_length=255, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'bell_execution_logs'
        ordering = ['-triggered_at']
        indexes = [
            models.Index(fields=['execution_date', 'bell_schedule']),
        ]

    def __str__(self):
        return f"{self.bell_name} @ {self.triggered_at} [{self.trigger_type}/{self.status}]"


class Notice(models.Model):
    """Announcements; show_on_kiosk ones appear as ticker on bell display."""
    NOTICE_TYPE_CHOICES = [
        ('INFO', 'Info'), ('EVENT', 'Event'), ('EXAM', 'Exam'),
        ('WARNING', 'Warning'), ('URGENT', 'Urgent'),
    ]
    title = models.CharField(max_length=200)
    message = models.TextField(blank=True, default='')
    notice_type = models.CharField(max_length=20, choices=NOTICE_TYPE_CHOICES, default='INFO')
    is_active = models.BooleanField(default=True)
    show_on_kiosk = models.BooleanField(default=True)
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'notices'
        ordering = ['-created_at']

    def __str__(self):
        return self.title

    def is_live(self, check_date=None):
        from datetime import date as _date
        d = check_date or timezone.localdate()
        if not self.is_active:
            return False
        if self.start_date and d < self.start_date:
            return False
        if self.end_date and d > self.end_date:
            return False
        return True


class BellDevice(models.Model):
    """Computers/speakers that play the bell; heartbeat tracks online status."""
    device_id = models.CharField(max_length=100, unique=True)
    name = models.CharField(max_length=100, blank=True, default='')
    location = models.CharField(max_length=100, blank=True, default='')
    is_bell_device = models.BooleanField(default=False)
    is_online = models.BooleanField(default=False)
    last_seen = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'bell_devices'
        ordering = ['name', 'device_id']

    def __str__(self):
        return self.name or self.device_id
