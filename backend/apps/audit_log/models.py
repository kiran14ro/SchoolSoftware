from django.db import models
from django.conf import settings
from django.utils import timezone

ACTION_CHOICES = [
    ('CREATE', 'Create'),
    ('UPDATE', 'Update'),
    ('DELETE', 'Delete'),
    ('LOGIN', 'Login'),
    ('LOGOUT', 'Logout'),
    ('POST', 'Post'),
    ('APPROVE', 'Approve'),
    ('REJECT', 'Reject'),
    ('CANCEL', 'Cancel'),
    ('PRINT', 'Print'),
    ('EXPORT', 'Export'),
    ('IMPORT', 'Import'),
    ('BACKUP', 'Backup'),
    ('RESTORE', 'Restore'),
    ('VIEW', 'View'),
    ('SEARCH', 'Search'),
    ('OTHER', 'Other'),
]

MODULE_CHOICES = [
    ('AUTH', 'Authentication'),
    ('STUDENT', 'Student'),
    ('TEACHER', 'Teacher'),
    ('ATTENDANCE', 'Attendance'),
    ('EXAMINATION', 'Examination'),
    ('FINANCE', 'Finance'),
    ('LIBRARY', 'Library'),
    ('TRANSPORT', 'Transport'),
    ('HOSTEL', 'Hostel'),
    ('INVENTORY', 'Inventory'),
    ('HR', 'Human Resources'),
    ('SETTINGS', 'Settings'),
    ('NOTIFICATION', 'Notification'),
    ('REPORTS', 'Reports'),
    ('CERTIFICATES', 'Certificates'),
    ('SYSTEM', 'System'),
    ('PORTAL', 'Portal'),
    ('AI', 'AI Agent'),
]

SEVERITY_CHOICES = [
    ('LOW', 'Low'),
    ('MEDIUM', 'Medium'),
    ('HIGH', 'High'),
    ('CRITICAL', 'Critical'),
]

LOGIN_STATUS_CHOICES = [
    ('SUCCESS', 'Success'),
    ('FAILED', 'Failed'),
    ('BLOCKED', 'Blocked'),
    ('LOCKED', 'Locked'),
    ('EXPIRED', 'Expired'),
    ('FORCE_LOGOUT', 'Force Logout'),
]

NETWORK_TYPE_CHOICES = [
    ('WIFI', 'WiFi'),
    ('ETHERNET', 'Ethernet'),
    ('MOBILE', 'Mobile Data'),
    ('VPN', 'VPN'),
    ('UNKNOWN', 'Unknown'),
]


class AuditLog(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    user_name = models.CharField(max_length=150, blank=True)
    user_role = models.CharField(max_length=20, blank=True)
    action = models.CharField(max_length=20, choices=ACTION_CHOICES)
    module = models.CharField(max_length=30, choices=MODULE_CHOICES, blank=True, db_index=True)
    model_name = models.CharField(max_length=100, db_index=True)
    record_type = models.CharField(max_length=100, blank=True)
    object_id = models.CharField(max_length=20, blank=True)
    object_repr = models.CharField(max_length=200, blank=True)
    changes = models.JSONField(null=True, blank=True, help_text='Changes made (old/new values)')
    before_data = models.JSONField(null=True, blank=True, help_text='Data before change')
    after_data = models.JSONField(null=True, blank=True, help_text='Data after change')
    ip_address = models.GenericIPAddressField(blank=True, null=True)
    user_agent = models.TextField(blank=True)
    browser = models.CharField(max_length=100, blank=True)
    os = models.CharField(max_length=100, blank=True)
    device = models.CharField(max_length=100, blank=True)
    device_type = models.CharField(max_length=20, blank=True)
    session_id = models.CharField(max_length=200, blank=True)
    request_url = models.CharField(max_length=500, blank=True)
    http_method = models.CharField(max_length=10, blank=True)
    response_status = models.IntegerField(null=True, blank=True)
    execution_time = models.FloatField(null=True, blank=True, help_text='Execution time in ms')
    page = models.CharField(max_length=200, blank=True)
    description = models.TextField(blank=True)
    remarks = models.CharField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = 'audit_logs'
        ordering = ['-created_at']
        verbose_name = 'Audit Log'
        verbose_name_plural = 'Audit Logs'
        indexes = [
            models.Index(fields=['user', '-created_at']),
            models.Index(fields=['module', '-created_at']),
            models.Index(fields=['action', '-created_at']),
        ]

    def __str__(self):
        return f"{self.user_name or self.user} {self.action} {self.model_name} at {self.created_at}"


class LoginHistory(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='login_history', null=True, blank=True)
    user_name = models.CharField(max_length=150, blank=True)
    user_role = models.CharField(max_length=20, blank=True)
    ip_address = models.GenericIPAddressField(blank=True, null=True)
    user_agent = models.TextField(blank=True)
    browser = models.CharField(max_length=100, blank=True)
    browser_version = models.CharField(max_length=50, blank=True)
    os = models.CharField(max_length=100, blank=True)
    os_version = models.CharField(max_length=50, blank=True)
    device = models.CharField(max_length=100, blank=True)
    device_type = models.CharField(max_length=20, blank=True, help_text='desktop/mobile/tablet')
    location = models.CharField(max_length=200, blank=True)
    country = models.CharField(max_length=100, blank=True)
    city = models.CharField(max_length=100, blank=True)
    network_type = models.CharField(max_length=20, choices=NETWORK_TYPE_CHOICES, default='UNKNOWN', blank=True)
    is_success = models.BooleanField(default=True)
    login_status = models.CharField(max_length=20, choices=LOGIN_STATUS_CHOICES, default='SUCCESS', db_index=True)
    failure_reason = models.CharField(max_length=200, blank=True)
    auth_method = models.CharField(max_length=50, blank=True, help_text='password/token/sso/oauth')
    session_id = models.CharField(max_length=200, blank=True)
    session_key = models.CharField(max_length=500, blank=True)
    remember_me = models.BooleanField(default=False)
    login_at = models.DateTimeField(auto_now_add=True, db_index=True)
    logout_at = models.DateTimeField(null=True, blank=True)
    is_active_session = models.BooleanField(default=True, db_index=True)

    class Meta:
        db_table = 'login_history'
        ordering = ['-login_at']
        verbose_name = 'Login History'
        verbose_name_plural = 'Login Histories'
        indexes = [
            models.Index(fields=['user', '-login_at']),
            models.Index(fields=['login_status', '-login_at']),
            models.Index(fields=['is_active_session']),
        ]

    def __str__(self):
        return f"{self.user_name or self.user} @ {self.login_at}"

    @property
    def session_duration(self):
        if self.logout_at:
            return (self.logout_at - self.login_at).total_seconds()
        return (timezone.now() - self.login_at).total_seconds()


class UserSession(models.Model):
    SESSION_STATUS_CHOICES = [
        ('ACTIVE', 'Active'),
        ('IDLE', 'Idle'),
        ('EXPIRED', 'Expired'),
        ('TERMINATED', 'Terminated'),
    ]

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='active_sessions')
    session_id = models.CharField(max_length=200, unique=True, db_index=True)
    login_history = models.ForeignKey(LoginHistory, on_delete=models.SET_NULL, null=True, blank=True, related_name='sessions')
    ip_address = models.GenericIPAddressField(blank=True, null=True)
    user_agent = models.TextField(blank=True)
    browser = models.CharField(max_length=100, blank=True)
    os = models.CharField(max_length=100, blank=True)
    device = models.CharField(max_length=100, blank=True)
    device_type = models.CharField(max_length=20, blank=True)
    current_module = models.CharField(max_length=50, blank=True)
    current_page = models.CharField(max_length=200, blank=True)
    status = models.CharField(max_length=20, choices=SESSION_STATUS_CHOICES, default='ACTIVE', db_index=True)
    login_at = models.DateTimeField(auto_now_add=True)
    last_activity = models.DateTimeField(auto_now=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'user_sessions'
        ordering = ['-last_activity']
        verbose_name = 'User Session'
        verbose_name_plural = 'User Sessions'

    def __str__(self):
        return f"{self.user} - {self.session_id[:20]}..."

    @property
    def idle_time(self):
        return (timezone.now() - self.last_activity).total_seconds()


class SecurityLog(models.Model):
    SEVERITY_CHOICES = [
        ('LOW', 'Low'),
        ('MEDIUM', 'Medium'),
        ('HIGH', 'High'),
        ('CRITICAL', 'Critical'),
    ]

    EVENT_TYPE_CHOICES = [
        ('INVALID_LOGIN', 'Invalid Login Attempt'),
        ('MULTI_FAILED_PASSWORD', 'Multiple Failed Passwords'),
        ('UNKNOWN_DEVICE', 'Login from Unknown Device'),
        ('DIFF_COUNTRY', 'Login from Different Country'),
        ('MULTI_SESSION', 'Multiple Concurrent Sessions'),
        ('SUSPICIOUS', 'Suspicious Activity'),
        ('PERMISSION_VIOLATION', 'Permission Violation'),
        ('UNAUTHORIZED_API', 'Unauthorized API Call'),
        ('TOKEN_EXPIRED', 'Token Expiration'),
        ('SESSION_HIJACK', 'Session Hijacking Detection'),
        ('CSRF_ERROR', 'CSRF Error'),
        ('JWT_ERROR', 'JWT Error'),
        ('FORCE_LOGOUT', 'Force Logout'),
        ('ACCOUNT_LOCKED', 'Account Locked'),
        ('PASSWORD_BREACH', 'Password Breach Detected'),
    ]

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='security_logs')
    user_name = models.CharField(max_length=150, blank=True)
    event_type = models.CharField(max_length=30, choices=EVENT_TYPE_CHOICES, db_index=True)
    severity = models.CharField(max_length=10, choices=SEVERITY_CHOICES, default='LOW', db_index=True)
    description = models.TextField()
    ip_address = models.GenericIPAddressField(blank=True, null=True)
    user_agent = models.TextField(blank=True)
    browser = models.CharField(max_length=100, blank=True)
    os = models.CharField(max_length=100, blank=True)
    device = models.CharField(max_length=100, blank=True)
    location = models.CharField(max_length=200, blank=True)
    session_id = models.CharField(max_length=200, blank=True)
    request_url = models.CharField(max_length=500, blank=True)
    http_method = models.CharField(max_length=10, blank=True)
    details = models.JSONField(null=True, blank=True)
    is_resolved = models.BooleanField(default=False)
    resolved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='resolved_security_logs')
    resolved_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = 'security_logs'
        ordering = ['-created_at']
        verbose_name = 'Security Log'
        verbose_name_plural = 'Security Logs'
        indexes = [
            models.Index(fields=['severity', '-created_at']),
            models.Index(fields=['event_type', '-created_at']),
            models.Index(fields=['user', '-created_at']),
        ]

    def __str__(self):
        return f"[{self.severity}] {self.event_type} - {self.user_name or 'Unknown'} at {self.created_at}"


class UserActivityLog(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='activity_logs')
    user_name = models.CharField(max_length=150, blank=True)
    user_role = models.CharField(max_length=20, blank=True)
    module = models.CharField(max_length=30, choices=MODULE_CHOICES, blank=True, db_index=True)
    page = models.CharField(max_length=200, blank=True)
    action_type = models.CharField(max_length=50, blank=True, db_index=True)
    description = models.TextField(blank=True)
    previous_value = models.JSONField(null=True, blank=True)
    new_value = models.JSONField(null=True, blank=True)
    record_id = models.CharField(max_length=50, blank=True)
    ip_address = models.GenericIPAddressField(blank=True, null=True)
    browser = models.CharField(max_length=100, blank=True)
    os = models.CharField(max_length=100, blank=True)
    device = models.CharField(max_length=100, blank=True)
    device_type = models.CharField(max_length=20, blank=True)
    session_id = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = 'user_activity_logs'
        ordering = ['-created_at']
        verbose_name = 'User Activity Log'
        verbose_name_plural = 'User Activity Logs'
        indexes = [
            models.Index(fields=['user', '-created_at']),
            models.Index(fields=['module', '-created_at']),
            models.Index(fields=['action_type', '-created_at']),
        ]

    def __str__(self):
        return f"{self.user_name} - {self.action_type} in {self.module} at {self.created_at}"
