import uuid
from django.db import models
from django.conf import settings


class AISettings(models.Model):
    provider = models.CharField(max_length=50, default='auto', choices=[
        ('auto', 'Auto (Free)'),
        ('pollinations', 'Pollinations (Free)'),
        ('gemini', 'Google Gemini'),
        ('openai', 'OpenAI'),
        ('anthropic', 'Anthropic'),
        ('groq', 'Groq'),
        ('ollama', 'Ollama (Local)'),
        ('custom', 'Custom Provider'),
    ])
    api_key = models.TextField(blank=True, default='')
    model = models.CharField(max_length=100, default='openai')
    temperature = models.FloatField(default=0.7)
    max_tokens = models.IntegerField(default=2048)
    is_enabled = models.BooleanField(default=True)
    system_prompt = models.TextField(default='', blank=True)
    custom_endpoint = models.URLField(blank=True, default='')
    rate_limit_per_minute = models.IntegerField(default=20)
    enable_homework_ai = models.BooleanField(default=True)
    enable_exam_ai = models.BooleanField(default=True)
    enable_attendance_ai = models.BooleanField(default=True)
    enable_fee_ai = models.BooleanField(default=True)
    enable_report_ai = models.BooleanField(default=True)
    enable_document_ai = models.BooleanField(default=False)
    enable_timetable_ai = models.BooleanField(default=True)
    enable_substitute_ai = models.BooleanField(default=True)
    enable_fee_collection_ai = models.BooleanField(default=True)
    enable_parent_comm_ai = models.BooleanField(default=True)
    enable_performance_ai = models.BooleanField(default=True)
    enable_lesson_plan_ai = models.BooleanField(default=True)
    enable_report_card_ai = models.BooleanField(default=True)
    enable_library_ai = models.BooleanField(default=True)
    enable_inventory_ai = models.BooleanField(default=True)
    enable_admission_ai = models.BooleanField(default=True)
    enable_transport_ai = models.BooleanField(default=True)
    enable_hostel_ai = models.BooleanField(default=True)
    enable_discipline_ai = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'AI Settings'
        verbose_name_plural = 'AI Settings'

    def __str__(self):
        return f"AI Settings ({self.provider} - {self.model})"

    def save(self, *args, **kwargs):
        if not self.pk:
            self.pk = 1
        super().save(*args, **kwargs)

    @classmethod
    def load(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj


class Conversation(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='ai_conversations')
    title = models.CharField(max_length=255, blank=True, default='New Conversation')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ['-updated_at']

    def __str__(self):
        return f"{self.user.username} - {self.title}"


class Message(models.Model):
    ROLE_CHOICES = [
        ('user', 'User'),
        ('assistant', 'Assistant'),
        ('system', 'System'),
        ('tool_call', 'Tool Call'),
        ('tool_result', 'Tool Result'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name='messages')
    role = models.CharField(max_length=20, choices=ROLE_CHOICES)
    content = models.TextField()
    tool_name = models.CharField(max_length=100, blank=True, default='')
    tool_input = models.JSONField(blank=True, default=dict)
    tool_output = models.JSONField(blank=True, default=dict)
    tokens_used = models.IntegerField(default=0)
    model_used = models.CharField(max_length=100, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at']

    def __str__(self):
        return f"{self.role}: {self.content[:50]}"


class AIToolLog(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='ai_tool_logs')
    conversation = models.ForeignKey(Conversation, on_delete=models.SET_NULL, null=True, blank=True, related_name='tool_logs')
    tool_name = models.CharField(max_length=100)
    tool_input = models.JSONField(default=dict)
    tool_output = models.JSONField(default=dict)
    success = models.BooleanField(default=True)
    error_message = models.TextField(blank=True, default='')
    execution_time_ms = models.IntegerField(default=0)
    data_accessed = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.user.username} - {self.tool_name} - {self.created_at}"


class AIUsageLog(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='ai_usage_logs')
    model = models.CharField(max_length=100)
    prompt_tokens = models.IntegerField(default=0)
    completion_tokens = models.IntegerField(default=0)
    total_tokens = models.IntegerField(default=0)
    cost_estimate = models.DecimalField(max_digits=10, decimal_places=6, default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.user.username} - {self.model} - {self.total_tokens} tokens"


class AIAgent(models.Model):
    AGENT_TYPES = [
        ('attendance', 'Attendance Agent'),
        ('homework', 'Homework Agent'),
        ('homework_checker', 'Homework Checking Agent'),
        ('exam_generator', 'Exam Paper Generator'),
        ('question_bank', 'Question Bank Agent'),
        ('timetable', 'Timetable Agent'),
        ('substitute', 'Teacher Substitute Agent'),
        ('fee_collection', 'Fee Collection Agent'),
        ('parent_comm', 'Parent Communication Agent'),
        ('performance', 'Performance Prediction Agent'),
        ('lesson_plan', 'Lesson Planning Agent'),
        ('report_card', 'Report Card Agent'),
        ('library', 'Library Agent'),
        ('inventory', 'Inventory Agent'),
        ('admission', 'Admission Agent'),
        ('transport', 'Transport Agent'),
        ('hostel', 'Hostel Agent'),
        ('discipline', 'Discipline Agent'),
        ('principal_dashboard', 'Principal AI Dashboard'),
        ('admin_dashboard', 'Admin AI Dashboard'),
    ]
    name = models.CharField(max_length=100)
    agent_type = models.CharField(max_length=30, choices=AGENT_TYPES, unique=True)
    description = models.TextField(blank=True, default='')
    is_enabled = models.BooleanField(default=True)
    requires_approval = models.BooleanField(default=True)
    auto_retry = models.BooleanField(default=False)
    max_retries = models.IntegerField(default=3)
    config = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['name']

    def __str__(self):
        return f"{self.name} ({self.get_agent_type_display()})"


class AITask(models.Model):
    STATUS_CHOICES = [
        ('requested', 'Requested'),
        ('processing', 'Processing'),
        ('waiting_approval', 'Waiting Approval'),
        ('completed', 'Completed'),
        ('rejected', 'Rejected'),
        ('failed', 'Failed'),
        ('retry', 'Retry'),
    ]
    PRIORITY_CHOICES = [
        ('low', 'Low'),
        ('medium', 'Medium'),
        ('high', 'High'),
        ('urgent', 'Urgent'),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    agent = models.ForeignKey(AIAgent, on_delete=models.CASCADE, related_name='tasks')
    task_type = models.CharField(max_length=50)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='requested')
    priority = models.CharField(max_length=10, choices=PRIORITY_CHOICES, default='medium')
    input_data = models.JSONField(default=dict)
    output_data = models.JSONField(default=dict, blank=True)
    error_message = models.TextField(blank=True, default='')
    retry_count = models.IntegerField(default=0)
    confidence_score = models.FloatField(default=0)
    prompt_version = models.CharField(max_length=50, blank=True, default='')
    requested_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name='ai_tasks_requested')
    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='ai_tasks_approved')
    approved_at = models.DateTimeField(null=True, blank=True)
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.agent.name} - {self.task_type} ({self.status})"


class AITaskLog(models.Model):
    task = models.ForeignKey(AITask, on_delete=models.CASCADE, related_name='logs')
    action = models.CharField(max_length=50)
    details = models.JSONField(default=dict)
    timestamp = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['timestamp']

    def __str__(self):
        return f"{self.task} - {self.action}"


class AIAuditLog(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    agent = models.ForeignKey(AIAgent, on_delete=models.SET_NULL, null=True, related_name='audit_logs')
    task = models.ForeignKey(AITask, on_delete=models.SET_NULL, null=True, blank=True, related_name='audit_logs')
    action = models.CharField(max_length=100)
    reason = models.TextField(blank=True, default='')
    confidence_score = models.FloatField(default=0)
    prompt_version = models.CharField(max_length=50, blank=True, default='')
    input_snapshot = models.JSONField(default=dict, blank=True)
    output_snapshot = models.JSONField(default=dict, blank=True)
    approver = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    final_result = models.CharField(max_length=20, blank=True, default='')
    timestamp = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-timestamp']

    def __str__(self):
        return f"{self.agent} - {self.action} - {self.timestamp}"


class AINotification(models.Model):
    TYPE_CHOICES = [
        ('alert', 'Alert'),
        ('reminder', 'Reminder'),
        ('suggestion', 'Suggestion'),
        ('approval', 'Approval Required'),
        ('report', 'Report'),
    ]
    agent = models.ForeignKey(AIAgent, on_delete=models.SET_NULL, null=True, related_name='notifications')
    task = models.ForeignKey(AITask, on_delete=models.SET_NULL, null=True, blank=True, related_name='notifications')
    recipient = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='ai_notifications')
    notification_type = models.CharField(max_length=20, choices=TYPE_CHOICES)
    title = models.CharField(max_length=200)
    message = models.TextField()
    is_read = models.BooleanField(default=False)
    action_url = models.CharField(max_length=200, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.title} -> {self.recipient}"
