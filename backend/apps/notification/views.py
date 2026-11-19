from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated
from .models import SMSLog, EmailLog, Notification, SMSTemplate, EmailTemplate
from .serializers import (
    SMSLogSerializer,
    EmailLogSerializer,
    NotificationSerializer,
    SMSTemplateSerializer,
    EmailTemplateSerializer,
)


class SMSLogViewSet(viewsets.ModelViewSet):
    queryset = SMSLog.objects.select_related('sent_by').all()
    serializer_class = SMSLogSerializer
    permission_classes = [IsAuthenticated]


class EmailLogViewSet(viewsets.ModelViewSet):
    queryset = EmailLog.objects.select_related('sent_by').all()
    serializer_class = EmailLogSerializer
    permission_classes = [IsAuthenticated]


class NotificationViewSet(viewsets.ModelViewSet):
    queryset = Notification.objects.select_related('recipient_user', 'sent_by').all()
    serializer_class = NotificationSerializer
    permission_classes = [IsAuthenticated]


class SMSTemplateViewSet(viewsets.ModelViewSet):
    queryset = SMSTemplate.objects.all()
    serializer_class = SMSTemplateSerializer
    permission_classes = [IsAuthenticated]


class EmailTemplateViewSet(viewsets.ModelViewSet):
    queryset = EmailTemplate.objects.all()
    serializer_class = EmailTemplateSerializer
    permission_classes = [IsAuthenticated]
