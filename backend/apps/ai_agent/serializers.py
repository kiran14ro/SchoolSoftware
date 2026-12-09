from rest_framework import serializers
from .models import (AISettings, Conversation, Message, AIToolLog, AIUsageLog,
                     AIAgent, AITask, AITaskLog, AIAuditLog, AINotification)


class AISettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = AISettings
        fields = '__all__'
        extra_kwargs = {
            'api_key': {'write_only': False},
        }

    def to_representation(self, instance):
        data = super().to_representation(instance)
        key = instance.api_key or ''
        if key:
            if len(key) > 8:
                data['api_key_masked'] = key[:4] + '****' + key[-4:]
            else:
                data['api_key_masked'] = '****'
        data['has_api_key'] = bool(key)
        # Never leak the raw key in normal API responses.
        data['api_key'] = ''
        return data


class MessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = Message
        fields = '__all__'
        read_only_fields = ('id', 'created_at', 'tokens_used', 'model_used')


class ConversationListSerializer(serializers.ModelSerializer):
    message_count = serializers.SerializerMethodField()
    last_message = serializers.SerializerMethodField()

    class Meta:
        model = Conversation
        fields = ('id', 'title', 'created_at', 'updated_at', 'is_active', 'message_count', 'last_message')

    def get_message_count(self, obj):
        return obj.messages.count()

    def get_last_message(self, obj):
        last = obj.messages.order_by('-created_at').first()
        if last:
            return {
                'content': last.content[:200],
                'role': last.role,
                'created_at': last.created_at,
            }
        return None


class ConversationDetailSerializer(serializers.ModelSerializer):
    messages = MessageSerializer(many=True, read_only=True)
    message_count = serializers.SerializerMethodField()
    user_name = serializers.CharField(source='user.full_name', read_only=True, default='')

    class Meta:
        model = Conversation
        fields = '__all__'

    def get_message_count(self, obj):
        return obj.messages.count()


class ChatRequestSerializer(serializers.Serializer):
    message = serializers.CharField(max_length=10000)
    conversation_id = serializers.UUIDField(required=False, allow_null=True)


class AIToolLogSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source='user.full_name', read_only=True)

    class Meta:
        model = AIToolLog
        fields = '__all__'


class AIUsageLogSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source='user.full_name', read_only=True)

    class Meta:
        model = AIUsageLog
        fields = '__all__'


class AIAgentSerializer(serializers.ModelSerializer):
    class Meta:
        model = AIAgent
        fields = '__all__'


class AITaskSerializer(serializers.ModelSerializer):
    agent_name = serializers.CharField(source='agent.name', read_only=True)
    agent_type = serializers.CharField(source='agent.agent_type', read_only=True)
    requested_by_name = serializers.CharField(source='requested_by.full_name', read_only=True, default='')
    approved_by_name = serializers.CharField(source='approved_by.full_name', read_only=True, default='')

    class Meta:
        model = AITask
        fields = '__all__'
        read_only_fields = ['id', 'created_at', 'updated_at', 'retry_count']


class AITaskLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = AITaskLog
        fields = '__all__'


class AIAuditLogSerializer(serializers.ModelSerializer):
    agent_name = serializers.CharField(source='agent.name', read_only=True, default='')
    approver_name = serializers.CharField(source='approver.full_name', read_only=True, default='')

    class Meta:
        model = AIAuditLog
        fields = '__all__'


class AINotificationSerializer(serializers.ModelSerializer):
    agent_name = serializers.CharField(source='agent.name', read_only=True, default='')
    recipient_name = serializers.CharField(source='recipient.full_name', read_only=True, default='')

    class Meta:
        model = AINotification
        fields = '__all__'
        read_only_fields = ['id', 'created_at']
