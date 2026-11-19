from django.contrib import admin
from .models import AuditLog, LoginHistory, UserSession, SecurityLog, UserActivityLog


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ['user_name', 'action', 'module', 'model_name', 'object_repr', 'ip_address', 'created_at']
    list_filter = ['action', 'module', 'model_name', 'created_at']
    search_fields = ['user_name', 'model_name', 'object_repr', 'remarks', 'ip_address']
    readonly_fields = [f.name for f in AuditLog._meta.get_fields() if hasattr(f, 'name')]
    date_hierarchy = 'created_at'


@admin.register(LoginHistory)
class LoginHistoryAdmin(admin.ModelAdmin):
    list_display = ['user_name', 'login_status', 'browser', 'os', 'device_type', 'ip_address', 'login_at', 'logout_at']
    list_filter = ['login_status', 'device_type', 'browser', 'os', 'login_at']
    search_fields = ['user_name', 'ip_address', 'browser', 'os', 'location']
    readonly_fields = [f.name for f in LoginHistory._meta.get_fields() if hasattr(f, 'name')]
    date_hierarchy = 'login_at'


@admin.register(UserSession)
class UserSessionAdmin(admin.ModelAdmin):
    list_display = ['session_id_short', 'user', 'status', 'browser', 'os', 'ip_address', 'last_activity']
    list_filter = ['status', 'device_type', 'browser']
    search_fields = ['session_id', 'ip_address', 'user__username']

    def session_id_short(self, obj):
        return obj.session_id[:20] + '...' if len(obj.session_id) > 20 else obj.session_id
    session_id_short.short_description = 'Session ID'
    readonly_fields = [f.name for f in UserSession._meta.get_fields() if hasattr(f, 'name')]


@admin.register(SecurityLog)
class SecurityLogAdmin(admin.ModelAdmin):
    list_display = ['user_name', 'event_type', 'severity', 'is_resolved', 'ip_address', 'created_at']
    list_filter = ['severity', 'event_type', 'is_resolved', 'created_at']
    search_fields = ['description', 'user_name', 'ip_address', 'location']
    readonly_fields = [f.name for f in SecurityLog._meta.get_fields() if hasattr(f, 'name')]
    date_hierarchy = 'created_at'


@admin.register(UserActivityLog)
class UserActivityLogAdmin(admin.ModelAdmin):
    list_display = ['user_name', 'action_type', 'module', 'page', 'ip_address', 'created_at']
    list_filter = ['module', 'action_type', 'created_at']
    search_fields = ['user_name', 'description', 'module', 'record_id']
    readonly_fields = [f.name for f in UserActivityLog._meta.get_fields() if hasattr(f, 'name')]
    date_hierarchy = 'created_at'
