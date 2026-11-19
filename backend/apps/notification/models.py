from django.conf import settings
from django.db import models


class SMSLog(models.Model):
    GATEWAY_CHOICES = [
        ('Sparrow', 'Sparrow'),
        ('TextLocal', 'TextLocal'),
        ('Twilio', 'Twilio'),
        ('Custom', 'Custom'),
    ]
    STATUS_CHOICES = [
        ('Pending', 'Pending'),
        ('Sent', 'Sent'),
        ('Failed', 'Failed'),
    ]

    recipient = models.CharField(max_length=20, help_text='Phone number')
    message = models.TextField()
    gateway = models.CharField(max_length=20, choices=GATEWAY_CHOICES, default='Sparrow')
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='Pending')
    response = models.TextField(blank=True)
    sent_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'sms_logs'
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.recipient} - {self.status}"


class EmailLog(models.Model):
    STATUS_CHOICES = [
        ('Pending', 'Pending'),
        ('Sent', 'Sent'),
        ('Failed', 'Failed'),
    ]

    recipient = models.EmailField()
    subject = models.CharField(max_length=200)
    body = models.TextField()
    attachment = models.FileField(upload_to='email_attachments/', null=True, blank=True)
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='Pending')
    response = models.TextField(blank=True)
    sent_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'email_logs'
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.recipient} - {self.subject}"


class Notification(models.Model):
    NOTIFICATION_TYPE_CHOICES = [
        ('Info', 'Info'),
        ('Warning', 'Warning'),
        ('Success', 'Success'),
        ('Error', 'Error'),
        ('Payment', 'Payment'),
        ('Due', 'Due'),
        ('Attendance', 'Attendance'),
        ('Exam', 'Exam'),
    ]

    title = models.CharField(max_length=200)
    message = models.TextField()
    recipient_user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, null=True, blank=True, related_name='notifications')
    recipient_role = models.CharField(max_length=50, blank=True, help_text='Send to all users with this role')
    is_read = models.BooleanField(default=False)
    read_at = models.DateTimeField(null=True, blank=True)
    notification_type = models.CharField(max_length=20, choices=NOTIFICATION_TYPE_CHOICES, default='Info')
    link = models.CharField(max_length=200, blank=True, help_text='Deep link URL')
    sent_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='sent_notifications')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'notifications'
        ordering = ['-created_at']

    def __str__(self):
        return self.title


class SMSTemplate(models.Model):
    name = models.CharField(max_length=100, unique=True)
    content = models.TextField(help_text='SMS content with {{placeholders}}')
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'sms_templates'

    def __str__(self):
        return self.name


class EmailTemplate(models.Model):
    name = models.CharField(max_length=100, unique=True)
    subject = models.CharField(max_length=200, help_text='Subject with {{placeholders}}')
    body = models.TextField(help_text='HTML body with {{placeholders}}')
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'email_templates'

    def __str__(self):
        return self.name
