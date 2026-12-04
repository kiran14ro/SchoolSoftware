from rest_framework import viewsets, status
from rest_framework.permissions import IsAuthenticated, IsAdminUser
from config.permissions import IsAdminOrReadForAccountant
from rest_framework.decorators import action
from rest_framework.response import Response
from django.contrib.auth import get_user_model
from django.db.models import Count, Q
from django.utils import timezone
from apps.school.dates import parse_date_value as parse_date
from datetime import timedelta

from .models import AuditLog, LoginHistory, UserSession, SecurityLog, UserActivityLog
from .serializers import (
    AuditLogSerializer, LoginHistorySerializer, UserSessionSerializer,
    SecurityLogSerializer, UserActivityLogSerializer,
)

User = get_user_model()


class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = AuditLog.objects.select_related('user').all()
    serializer_class = AuditLogSerializer
    permission_classes = [IsAuthenticated, IsAdminOrReadForAccountant]
    filterset_fields = ['action', 'model_name', 'user', 'module', 'http_method']
    search_fields = ['model_name', 'object_repr', 'remarks', 'user_name', 'description', 'ip_address', 'session_id', 'request_url']
    ordering_fields = ['created_at', 'action', 'module']


class LoginHistoryViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = LoginHistory.objects.select_related('user').all()
    serializer_class = LoginHistorySerializer
    permission_classes = [IsAuthenticated, IsAdminOrReadForAccountant]
    filterset_fields = ['user', 'is_success', 'login_status', 'device_type', 'auth_method']
    search_fields = ['user_name', 'ip_address', 'browser', 'os', 'device', 'location', 'session_id', 'user__username', 'user__first_name', 'user__last_name']
    ordering_fields = ['login_at', 'logout_at', 'login_status']

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params

        date_from = params.get('date_from')
        date_to = params.get('date_to')
        if date_from:
            d = parse_date(date_from)
            if d:
                qs = qs.filter(login_at__date__gte=d)
        if date_to:
            d = parse_date(date_to)
            if d:
                qs = qs.filter(login_at__date__lte=d)

        role = params.get('role')
        if role:
            qs = qs.filter(user__role=role)

        return qs


class UserSessionViewSet(viewsets.ModelViewSet):
    queryset = UserSession.objects.select_related('user').all()
    serializer_class = UserSessionSerializer
    permission_classes = [IsAuthenticated, IsAdminOrReadForAccountant]
    filterset_fields = ['user', 'status', 'device_type']
    search_fields = ['user_name', 'ip_address', 'browser', 'os', 'session_id']
    ordering_fields = ['last_activity', 'login_at', 'status']

    @action(detail=True, methods=['post'])
    def force_logout(self, request, pk=None):
        session = self.get_object()
        session.status = 'TERMINATED'
        session.save()
        return Response({'status': 'Session terminated'})

    @action(detail=False, methods=['get'])
    def active_count(self, request):
        count = UserSession.objects.filter(status='ACTIVE').count()
        return Response({'count': count})


class SecurityLogViewSet(viewsets.ModelViewSet):
    queryset = SecurityLog.objects.select_related('user').all()
    serializer_class = SecurityLogSerializer
    permission_classes = [IsAuthenticated, IsAdminOrReadForAccountant]
    filterset_fields = ['event_type', 'severity', 'is_resolved', 'user']
    search_fields = ['description', 'user_name', 'ip_address', 'location']
    ordering_fields = ['created_at', 'severity', 'event_type']

    @action(detail=True, methods=['post'])
    def resolve(self, request, pk=None):
        log = self.get_object()
        log.is_resolved = True
        log.resolved_by = request.user
        log.resolved_at = timezone.now()
        log.save()
        return Response({'status': 'Resolved'})


class UserActivityLogViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = UserActivityLog.objects.select_related('user').all()
    serializer_class = UserActivityLogSerializer
    permission_classes = [IsAuthenticated, IsAdminOrReadForAccountant]
    filterset_fields = ['user', 'module', 'action_type']
    search_fields = ['description', 'user_name', 'module', 'action_type', 'record_id', 'ip_address', 'session_id']
    ordering_fields = ['created_at', 'module', 'action_type']

    def get_queryset(self):
        qs = super().get_queryset()
        params = self.request.query_params

        date_from = params.get('date_from')
        date_to = params.get('date_to')
        if date_from:
            d = parse_date(date_from)
            if d:
                qs = qs.filter(created_at__date__gte=d)
        if date_to:
            d = parse_date(date_to)
            if d:
                qs = qs.filter(created_at__date__lte=d)

        role = params.get('role')
        if role:
            qs = qs.filter(user__role=role)

        return qs


class AuditDashboardView(viewsets.ViewSet):
    permission_classes = [IsAuthenticated, IsAdminOrReadForAccountant]

    def list(self, request):
        now = timezone.now()
        today = now.date()
        month_start = today.replace(day=1)
        hour_ago = now - timedelta(hours=1)

        total_users = User.objects.count()
        active_users_today = LoginHistory.objects.filter(
            login_at__date=today, is_success=True
        ).values('user').distinct().count()

        logged_in_now = LoginHistory.objects.filter(
            is_success=True, logout_at__isnull=True, login_at__gte=hour_ago
        ).values('user').distinct().count()

        failed_logins_today = LoginHistory.objects.filter(
            login_at__date=today, is_success=False
        ).count()

        successful_logins_today = LoginHistory.objects.filter(
            login_at__date=today, is_success=True
        ).count()

        locked_accounts = 0
        disabled_accounts = User.objects.filter(is_active=False).count()

        new_users_this_month = User.objects.filter(
            date_joined__date__gte=month_start
        ).count()

        total_activities = AuditLog.objects.count() + UserActivityLog.objects.count()
        total_security_events = SecurityLog.objects.count()
        unresolved_security = SecurityLog.objects.filter(is_resolved=False).count()

        login_trend = []
        for i in range(6, -1, -1):
            d = today - timedelta(days=i)
            count = LoginHistory.objects.filter(login_at__date=d, is_success=True).count()
            failed = LoginHistory.objects.filter(login_at__date=d, is_success=False).count()
            login_trend.append({
                'date': d.strftime('%Y-%m-%d'),
                'label': d.strftime('%a'),
                'success': count,
                'failed': failed,
                'total': count + failed,
            })

        hourly_activity = []
        for h in range(24):
            count = LoginHistory.objects.filter(
                login_at__date=today, login_at__hour=h
            ).count()
            hourly_activity.append({'hour': h, 'label': f'{h:02d}:00', 'count': count})

        device_dist = list(
            LoginHistory.objects.filter(login_at__date__gte=today - timedelta(days=30))
            .exclude(device_type='')
            .values('device_type')
            .annotate(count=Count('id'))
            .order_by('-count')[:6]
        )

        browser_dist = list(
            LoginHistory.objects.filter(login_at__date__gte=today - timedelta(days=30))
            .exclude(browser='')
            .values('browser')
            .annotate(count=Count('id'))
            .order_by('-count')[:8]
        )

        os_dist = list(
            LoginHistory.objects.filter(login_at__date__gte=today - timedelta(days=30))
            .exclude(os='')
            .values('os')
            .annotate(count=Count('id'))
            .order_by('-count')[:8]
        )

        recent_activities = list(
            AuditLog.objects.select_related('user')
            .order_by('-created_at')[:10]
            .values('id', 'user_name', 'action', 'model_name', 'object_repr', 'ip_address', 'created_at')
        )
        for a in recent_activities:
            a['created_at'] = a['created_at'].isoformat() if a['created_at'] else None

        top_users = list(
            LoginHistory.objects.filter(is_success=True)
            .values('user__username', 'user__role')
            .annotate(login_count=Count('id'))
            .order_by('-login_count')[:10]
        )
        for u in top_users:
            u['username'] = u.pop('user__username', '')
            u['role'] = u.pop('user__role', '')

        return Response({
            'total_users': total_users,
            'active_users_today': active_users_today,
            'logged_in_now': logged_in_now,
            'failed_logins_today': failed_logins_today,
            'successful_logins_today': successful_logins_today,
            'locked_accounts': locked_accounts,
            'disabled_accounts': disabled_accounts,
            'new_users_this_month': new_users_this_month,
            'total_activities': total_activities,
            'total_security_events': total_security_events,
            'unresolved_security': unresolved_security,
            'login_trend': login_trend,
            'hourly_activity': hourly_activity,
            'device_distribution': device_dist,
            'browser_distribution': browser_dist,
            'os_distribution': os_dist,
            'recent_activities': recent_activities,
            'top_users': top_users,
        })
