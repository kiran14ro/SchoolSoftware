from django.contrib import admin
from .models import DatabaseBackup


@admin.register(DatabaseBackup)
class DatabaseBackupAdmin(admin.ModelAdmin):
    list_display = ['name', 'backup_type', 'status', 'file_size', 'created_at']
    list_filter = ['status', 'backup_type', 'created_at']
    readonly_fields = ['name', 'backup_type', 'file', 'file_size', 'status', 'notes', 'created_by', 'created_at']
