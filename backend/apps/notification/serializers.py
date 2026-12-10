from rest_framework import serializers
from .models import SMSLog, EmailLog, Notification, SMSTemplate, EmailTemplate


class SMSLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = SMSLog
        fields = '__all__'
        read_only_fields = ['created_at']


class EmailLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = EmailLog
        fields = '__all__'
        read_only_fields = ['created_at']


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = '__all__'
        read_only_fields = ['created_at']


class SMSTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = SMSTemplate
        fields = '__all__'


class EmailTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = EmailTemplate
        fields = '__all__'


class SMSSettingSerializer(serializers.ModelSerializer):
    class Meta:
        from .models import SMSSetting
        model = SMSSetting
        fields = ['id', 'provider', 'api_key', 'sender_id']
        read_only_fields = ['id']


class EmailSettingSerializer(serializers.ModelSerializer):
    class Meta:
        from .models import EmailSetting
        model = EmailSetting
        fields = ['id', 'host', 'port', 'encryption', 'email', 'password']
        read_only_fields = ['id']

    def validate_port(self, value):
        if value < 1 or value > 65535:
            raise serializers.ValidationError('Port must be between 1 and 65535.')
        return value


class NotificationSettingSerializer(serializers.ModelSerializer):
    class Meta:
        from .models import NotificationSetting
        model = NotificationSetting
        fields = ['id', 'push_notifications', 'in_app_alerts']
        read_only_fields = ['id']
