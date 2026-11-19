from rest_framework import serializers
from .models import AuditLog, LoginHistory, UserSession, SecurityLog, UserActivityLog


class AuditLogSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source='user.username', read_only=True, default='')
    user_role = serializers.CharField(source='user.role', read_only=True, default='')

    class Meta:
        model = AuditLog
        fields = '__all__'
        read_only_fields = ['created_at']


class LoginHistorySerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source='user.username', read_only=True, default='')
    user_role = serializers.CharField(source='user.role', read_only=True, default='')
    user_full_name = serializers.SerializerMethodField()
    user_email = serializers.SerializerMethodField()
    session_duration = serializers.ReadOnlyField()

    class Meta:
        model = LoginHistory
        fields = '__all__'
        read_only_fields = ['created_at']

    def get_user_full_name(self, obj):
        if obj.user:
            return obj.user.full_name
        return ''

    def get_user_email(self, obj):
        if obj.user:
            return obj.user.email
        return ''


class UserSessionSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source='user.username', read_only=True, default='')
    user_role = serializers.CharField(source='user.role', read_only=True, default='')
    user_full_name = serializers.SerializerMethodField()
    idle_time = serializers.ReadOnlyField()

    class Meta:
        model = UserSession
        fields = '__all__'

    def get_user_full_name(self, obj):
        if obj.user:
            return obj.user.full_name
        return ''


class SecurityLogSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source='user.username', read_only=True, default='')
    user_role = serializers.CharField(source='user.role', read_only=True, default='')

    class Meta:
        model = SecurityLog
        fields = '__all__'
        read_only_fields = ['created_at']


class UserActivityLogSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source='user.username', read_only=True, default='')
    user_role = serializers.CharField(source='user.role', read_only=True, default='')
    user_full_name = serializers.SerializerMethodField()

    class Meta:
        model = UserActivityLog
        fields = '__all__'
        read_only_fields = ['created_at']

    def get_user_full_name(self, obj):
        if obj.user:
            return obj.user.full_name
        return ''


class AuditDashboardSerializer(serializers.Serializer):
    total_users = serializers.IntegerField()
    active_users_today = serializers.IntegerField()
    logged_in_now = serializers.IntegerField()
    failed_logins_today = serializers.IntegerField()
    successful_logins_today = serializers.IntegerField()
    locked_accounts = serializers.IntegerField()
    disabled_accounts = serializers.IntegerField()
    new_users_this_month = serializers.IntegerField()
    total_activities = serializers.IntegerField()
    total_security_events = serializers.IntegerField()
    unresolved_security = serializers.IntegerField()
    login_trend = serializers.ListField()
    hourly_activity = serializers.ListField()
    device_distribution = serializers.ListField()
    browser_distribution = serializers.ListField()
    os_distribution = serializers.ListField()
    recent_activities = serializers.ListField()
    top_users = serializers.ListField()
