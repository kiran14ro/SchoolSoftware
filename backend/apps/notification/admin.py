from django.contrib import admin
from .models import SMSLog, EmailLog, Notification, SMSTemplate, EmailTemplate


@admin.register(SMSLog)
class SMSLogAdmin(admin.ModelAdmin):
    list_display = ['recipient', 'gateway', 'status', 'sent_by', 'created_at']
    list_filter = ['gateway', 'status']
    search_fields = ['recipient', 'message']
    readonly_fields = ['created_at']


@admin.register(EmailLog)
class EmailLogAdmin(admin.ModelAdmin):
    list_display = ['recipient', 'subject', 'status', 'sent_by', 'created_at']
    list_filter = ['status']
    search_fields = ['recipient', 'subject']
    readonly_fields = ['created_at']


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ['title', 'notification_type', 'recipient_user', 'is_read', 'created_at']
    list_filter = ['notification_type', 'is_read']
    search_fields = ['title', 'message']
    readonly_fields = ['created_at']


@admin.register(SMSTemplate)
class SMSTemplateAdmin(admin.ModelAdmin):
    list_display = ['name', 'is_active']
    search_fields = ['name']


@admin.register(EmailTemplate)
class EmailTemplateAdmin(admin.ModelAdmin):
    list_display = ['name', 'is_active']
    search_fields = ['name']
