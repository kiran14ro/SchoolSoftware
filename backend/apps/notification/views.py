from django.db.models import Q
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import SMSLog, EmailLog, Notification, SMSTemplate, EmailTemplate
from .serializers import (
    SMSLogSerializer,
    EmailLogSerializer,
    NotificationSerializer,
    SMSTemplateSerializer,
    EmailTemplateSerializer,
)

# Roles that produce messages; everyone else may only read their own and
# tick their own as read.
STAFF_ROLES = ('ADMIN', 'TEACHER', 'RECEPTIONIST')


def _require_staff(request):
    if getattr(request.user, 'role', '') not in STAFF_ROLES:
        raise PermissionDenied('Only admins, teachers and receptionists can do this.')


class SMSLogViewSet(viewsets.ModelViewSet):
    queryset = SMSLog.objects.select_related('sent_by').all()
    serializer_class = SMSLogSerializer
    permission_classes = [IsAuthenticated]

    def perform_create(self, serializer):
        _require_staff(self.request)

    def perform_update(self, serializer):
        _require_staff(self.request)

    def perform_destroy(self, instance):
        _require_staff(self.request)


class EmailLogViewSet(viewsets.ModelViewSet):
    queryset = EmailLog.objects.select_related('sent_by').all()
    serializer_class = EmailLogSerializer
    permission_classes = [IsAuthenticated]

    def perform_create(self, serializer):
        _require_staff(self.request)

    def perform_update(self, serializer):
        _require_staff(self.request)

    def perform_destroy(self, instance):
        _require_staff(self.request)


class NotificationViewSet(viewsets.ModelViewSet):
    """Staff see everything; a signed-in pupil or parent sees only what was
    sent to them (or broadcast to their role) - not every other account's."""

    serializer_class = NotificationSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['is_read', 'notification_type']
    search_fields = ['title', 'message']
    ordering_fields = ['created_at']
    ordering = ['-created_at']

    def get_queryset(self):
        user = self.request.user
        qs = Notification.objects.select_related('recipient_user', 'sent_by').all()
        if getattr(user, 'is_superuser', False) or getattr(user, 'role', '') in STAFF_ROLES:
            return qs
        return qs.filter(Q(recipient_user=user) | Q(recipient_role=user.role or '\x00'))

    def perform_create(self, serializer):
        _require_staff(self.request)
        serializer.save(sent_by=self.request.user)

    def perform_update(self, serializer):
        # A pupil may tick their own notice as read, never rewrite it.
        if getattr(self.request.user, 'role', '') in STAFF_ROLES:
            serializer.save()
            return
        instance = serializer.instance
        if instance.recipient_user_id != self.request.user.id:
            raise PermissionDenied('This notification is not yours.')
        serializer.save(
            is_read=serializer.validated_data.get('is_read', instance.is_read),
            read_at=serializer.validated_data.get('read_at', instance.read_at),
        )

    def perform_destroy(self, instance):
        _require_staff(self.request)

    @action(detail=True, methods=['post'])
    def mark_read(self, request, pk=None):
        notif = self.get_object()
        if notif.recipient_user_id and notif.recipient_user_id != request.user.id \
                and getattr(request.user, 'role', '') not in STAFF_ROLES:
            raise PermissionDenied('This notification is not yours.')
        notif.is_read = True
        notif.read_at = notif.read_at or timezone.now()
        notif.save(update_fields=['is_read', 'read_at'])
        return Response({'status': 'ok'})

    @action(detail=False, methods=['post'])
    def mark_all_read(self, request):
        updated = Notification.objects.filter(
            recipient_user=request.user, is_read=False,
        ).update(is_read=True)
        return Response({'status': 'ok', 'updated': updated})

    @action(detail=False, methods=['get'])
    def unread_count(self, request):
        count = Notification.objects.filter(recipient_user=request.user, is_read=False).count()
        return Response({'count': count})


class SMSTemplateViewSet(viewsets.ModelViewSet):
    queryset = SMSTemplate.objects.all()
    serializer_class = SMSTemplateSerializer
    permission_classes = [IsAuthenticated]

    def perform_create(self, serializer):
        _require_staff(self.request)

    def perform_update(self, serializer):
        _require_staff(self.request)

    def perform_destroy(self, instance):
        _require_staff(self.request)


class EmailTemplateViewSet(viewsets.ModelViewSet):
    queryset = EmailTemplate.objects.all()
    serializer_class = EmailTemplateSerializer
    permission_classes = [IsAuthenticated]

    def perform_create(self, serializer):
        _require_staff(self.request)

    def perform_update(self, serializer):
        _require_staff(self.request)

    def perform_destroy(self, instance):
        _require_staff(self.request)


class SMSSettingView(viewsets.ViewSet):
    """One SMS settings row, read and written at the same URL."""
    from .models import SMSSetting as _Model
    from .serializers import SMSSettingSerializer as _Serializer

    def list(self, request):
        return Response(self._Serializer(self._Model.load()).data)

    def _save(self, request):
        ser = self._Serializer(self._Model.load(), data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    update = _save
    partial_update = _save


class EmailSettingView(viewsets.ViewSet):
    """One SMTP settings row, read and written at the same URL."""
    from .models import EmailSetting as _Model
    from .serializers import EmailSettingSerializer as _Serializer

    def list(self, request):
        return Response(self._Serializer(self._Model.load()).data)

    def _save(self, request):
        ser = self._Serializer(self._Model.load(), data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    update = _save
    partial_update = _save


class NotificationSettingView(viewsets.ViewSet):
    """One notification settings row, read and written at the same URL."""
    from .models import NotificationSetting as _Model
    from .serializers import NotificationSettingSerializer as _Serializer

    def list(self, request):
        return Response(self._Serializer(self._Model.load()).data)

    def _save(self, request):
        ser = self._Serializer(self._Model.load(), data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    update = _save
    partial_update = _save
