from django.contrib import admin
from .models import (AISettings, Conversation, Message, AIToolLog, AIUsageLog,
                     AIAgent, AITask, AITaskLog, AIAuditLog, AINotification)


@admin.register(AISettings)
class AISettingsAdmin(admin.ModelAdmin):
    list_display = ('provider', 'model', 'is_enabled', 'updated_at')


@admin.register(Conversation)
class ConversationAdmin(admin.ModelAdmin):
    list_display = ('title', 'user', 'is_active', 'created_at', 'updated_at')
    list_filter = ('is_active', 'created_at')
    search_fields = ('title', 'user__username')


@admin.register(Message)
class MessageAdmin(admin.ModelAdmin):
    list_display = ('conversation', 'role', 'tool_name', 'tokens_used', 'created_at')
    list_filter = ('role', 'created_at')
    search_fields = ('content',)


@admin.register(AIToolLog)
class AIToolLogAdmin(admin.ModelAdmin):
    list_display = ('user', 'tool_name', 'success', 'execution_time_ms', 'created_at')
    list_filter = ('tool_name', 'success', 'created_at')


@admin.register(AIUsageLog)
class AIUsageLogAdmin(admin.ModelAdmin):
    list_display = ('user', 'model', 'total_tokens', 'cost_estimate', 'created_at')
    list_filter = ('model', 'created_at')


@admin.register(AIAgent)
class AIAgentAdmin(admin.ModelAdmin):
    list_display = ('name', 'agent_type', 'is_enabled', 'requires_approval')
    list_filter = ('agent_type', 'is_enabled')


@admin.register(AITask)
class AITaskAdmin(admin.ModelAdmin):
    list_display = ('agent', 'task_type', 'status', 'priority', 'confidence_score', 'created_at')
    list_filter = ('status', 'priority', 'agent__agent_type')
    search_fields = ('task_type',)


@admin.register(AITaskLog)
class AITaskLogAdmin(admin.ModelAdmin):
    list_display = ('task', 'action', 'timestamp')
    list_filter = ('action',)


@admin.register(AIAuditLog)
class AIAuditLogAdmin(admin.ModelAdmin):
    list_display = ('agent', 'action', 'confidence_score', 'final_result', 'timestamp')
    list_filter = ('final_result', 'agent__agent_type')
    search_fields = ('action', 'reason')


@admin.register(AINotification)
class AINotificationAdmin(admin.ModelAdmin):
    list_display = ('title', 'recipient', 'notification_type', 'is_read', 'created_at')
    list_filter = ('notification_type', 'is_read')
