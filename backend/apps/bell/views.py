from datetime import datetime, date, time as dtime, timedelta
from zoneinfo import ZoneInfo

from django.utils import timezone
from rest_framework import viewsets, status
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied

from .models import BellSound, BellSchedule, BellSettings, BellExecutionLog, SpecialSchedule, Notice, BellDevice
from .serializers import (
    BellSoundSerializer, BellScheduleSerializer, BellSettingsSerializer,
    BellExecutionLogSerializer, SpecialScheduleSerializer,
    NoticeSerializer, BellDeviceSerializer,
)

MANAGE_ROLES = ('ADMIN', 'ACCOUNTANT')
RING_ROLES = ('ADMIN', 'ACCOUNTANT', 'TEACHER')


def _check_manage(request):
    if getattr(request.user, 'role', None) not in MANAGE_ROLES:
        raise PermissionDenied('Only admins/accountants can do this.')


def _played_today(sched):
    """Completed bells (PLAYED today, auto/manual) cannot ring again."""
    return BellExecutionLog.objects.filter(
        bell_schedule=sched, execution_date=timezone.localdate(),
        status='PLAYED',
        trigger_type__in=('AUTOMATIC', 'MANUAL')).exists()


def _time_passed_today(sched):
    """Bell start-time already passed (school timezone) → cannot ring."""
    s = _settings()
    now, _tz = _now_in_tz(s.timezone)
    st = sched.start_time
    if not st:
        return False
    return (st.hour, st.minute, st.second) < (now.hour, now.minute, now.second)


def _settings():
    obj, _ = BellSettings.objects.get_or_create(pk=1)
    return obj


def _now_in_tz(tz_name='Asia/Kathmandu'):
    try:
        tz = ZoneInfo(tz_name)
    except Exception:
        tz = ZoneInfo('Asia/Kathmandu')
    return timezone.now().astimezone(tz), tz


def _active_special():
    """Highest-priority active special schedule whose date window matches today (if set)."""
    today = timezone.localdate()
    specials = SpecialSchedule.objects.filter(is_active=True).order_by('-priority')
    for sp in specials:
        if sp.start_date and today < sp.start_date:
            continue
        if sp.end_date and today > sp.end_date:
            continue
        return sp
    return None


def _is_holiday(check_date):
    from apps.school.models import Holiday
    h = Holiday.objects.filter(date=check_date).first()
    if h:
        return True, h.name
    # also respect per-class holiday assignments? global check: any assignment on date
    try:
        from apps.attendance.models import HolidayAssignment
        a = HolidayAssignment.objects.filter(date=check_date).first()
        if a:
            return True, a.reason or 'Class holiday'
    except Exception:
        pass
    return False, ''


def _is_working_day(weekday):
    from apps.school.models import WorkingDay
    try:
        wd = WorkingDay.objects.filter(day_number=weekday).first()
        if wd:
            return wd.is_working, wd.day_name
    except Exception:
        pass
    # default Nepal: Sun-Fri working, Sat off
    return (weekday != 6), ''


def _schedule_scope():
    """Return (special_or_None, queryset of applicable schedules). Special overrides normal."""
    special = _active_special()
    if special:
        return special, BellSchedule.objects.filter(
            is_active=True, special_schedule=special).select_related('sound', 'special_schedule')
    return None, BellSchedule.objects.filter(
        is_active=True, special_schedule__isnull=True).select_related('sound', 'special_schedule')


def _serialize_schedule_list(qs, request):
    return BellScheduleSerializer(qs.order_by('start_time'), many=True, context={'request': request}).data


class BellSoundViewSet(viewsets.ModelViewSet):
    queryset = BellSound.objects.all()
    serializer_class = BellSoundSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['sound_type', 'is_default', 'is_active']
    search_fields = ['name']

    def perform_create(self, serializer):
        if self.request.user.role not in MANAGE_ROLES:
            raise PermissionDenied('Only admins/accountants can manage bell sounds.')
        serializer.save()

    def perform_update(self, serializer):
        if self.request.user.role not in MANAGE_ROLES:
            raise PermissionDenied('Only admins/accountants can manage bell sounds.')
        serializer.save()

    def perform_destroy(self, instance):
        if self.request.user.role not in MANAGE_ROLES:
            raise PermissionDenied('Only admins/accountants can manage bell sounds.')
        instance.delete()


class SpecialScheduleViewSet(viewsets.ModelViewSet):
    queryset = SpecialSchedule.objects.all()
    serializer_class = SpecialScheduleSerializer
    permission_classes = [IsAuthenticated]

    def _check_manage(self):
        if self.request.user.role not in MANAGE_ROLES:
            raise PermissionDenied('Only admins/accountants can manage special schedules.')

    def perform_create(self, serializer):
        self._check_manage()
        serializer.save()

    def perform_update(self, serializer):
        self._check_manage()
        serializer.save()

    def perform_destroy(self, instance):
        self._check_manage()
        instance.delete()

    @action(detail=True, methods=['post'])
    def activate(self, request, pk=None):
        self._check_manage()
        sp = self.get_object()
        sp.is_active = True
        sp.save(update_fields=['is_active', 'updated_at'])
        return Response(SpecialScheduleSerializer(sp).data)

    @action(detail=True, methods=['post'])
    def deactivate(self, request, pk=None):
        self._check_manage()
        sp = self.get_object()
        sp.is_active = False
        sp.save(update_fields=['is_active', 'updated_at'])
        return Response(SpecialScheduleSerializer(sp).data)


class BellScheduleViewSet(viewsets.ModelViewSet):
    queryset = BellSchedule.objects.select_related('sound', 'special_schedule').all()
    serializer_class = BellScheduleSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['bell_type', 'is_active', 'special_schedule']
    search_fields = ['name', 'remarks']
    ordering_fields = ['start_time', 'priority']

    def _check_manage(self):
        if self.request.user.role not in MANAGE_ROLES:
            raise PermissionDenied('Only admins/accountants can manage bell schedules.')

    def perform_create(self, serializer):
        self._check_manage()
        serializer.save()

    def perform_update(self, serializer):
        self._check_manage()
        serializer.save()

    def perform_destroy(self, instance):
        self._check_manage()
        instance.delete()

    @action(detail=True, methods=['post'], url_path='test')
    def test_bell(self, request, pk=None):
        sched = self.get_object()
        log = BellExecutionLog.objects.create(
            bell_schedule=sched, bell_name=sched.name,
            scheduled_time=sched.start_time, execution_date=timezone.localdate(),
            trigger_type='TEST', status='PLAYED',
            sound_name=sched.sound.name if sched.sound else '',
            device_id=request.data.get('device_id', '')[:100],
            remarks='Test ring',
        )
        data = BellScheduleSerializer(sched, context={'request': request}).data
        data['execution_log_id'] = log.id
        return Response(data)

    @action(detail=True, methods=['post'], url_path='ring')
    def ring_now(self, request, pk=None):
        if request.user.role not in RING_ROLES:
            raise PermissionDenied('You do not have permission to ring the bell.')
        sched = self.get_object()
        if _played_today(sched):
            return Response({'detail': 'This bell already played today.'},
                            status=status.HTTP_400_BAD_REQUEST)
        if _time_passed_today(sched):
            return Response({'detail': 'Bell time already passed.'},
                            status=status.HTTP_400_BAD_REQUEST)
        log = BellExecutionLog.objects.create(
            bell_schedule=sched, bell_name=sched.name,
            scheduled_time=sched.start_time, execution_date=timezone.localdate(),
            trigger_type='MANUAL', status='PLAYED',
            sound_name=sched.sound.name if sched.sound else '',
            device_id=request.data.get('device_id', '')[:100],
            remarks=request.data.get('remarks', '')[:255],
        )
        data = BellScheduleSerializer(sched, context={'request': request}).data
        data['execution_log_id'] = log.id
        return Response(data)


class BellSettingsViewSet(viewsets.ViewSet):
    permission_classes = [IsAuthenticated]

    def list(self, request):
        s = _settings()
        return Response(BellSettingsSerializer(s).data)

    def create(self, request):
        return self.update(request)

    def update(self, request, pk=None):
        if request.user.role not in MANAGE_ROLES:
            raise PermissionDenied('Only admins/accountants can change bell settings.')
        s = _settings()
        ser = BellSettingsSerializer(s, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    @action(detail=False, methods=['get', 'put', 'patch'], url_path='settings')
    def config(self, request):
        if request.method == 'GET':
            return self.list(request)
        return self.update(request)


class BellExecutionLogViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = BellExecutionLog.objects.select_related('bell_schedule').all()
    serializer_class = BellExecutionLogSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['trigger_type', 'status', 'execution_date', 'bell_schedule']
    search_fields = ['bell_name', 'sound_name', 'remarks']
    ordering_fields = ['triggered_at', 'execution_date']

    @action(detail=False, methods=['delete'], url_path='clear')
    def clear_history(self, request):
        _check_manage(request)
        before = request.query_params.get('before')
        qs = BellExecutionLog.objects.all()
        if before:
            qs = qs.filter(execution_date__lt=before)
        n, _ = qs.delete()
        return Response({'deleted': n})


class NoticeViewSet(viewsets.ModelViewSet):
    queryset = Notice.objects.all()
    serializer_class = NoticeSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['notice_type', 'is_active', 'show_on_kiosk']
    search_fields = ['title', 'message']

    def _manage(self):
        _check_manage(self.request)

    def perform_create(self, serializer):
        self._manage()
        serializer.save()

    def perform_update(self, serializer):
        self._manage()
        serializer.save()

    def perform_destroy(self, instance):
        self._manage()
        instance.delete()

    @action(detail=False, methods=['get'], url_path='active')
    def active(self, request):
        today = timezone.localdate()
        qs = Notice.objects.filter(is_active=True)
        if request.query_params.get('kiosk') in ('1', 'true', 'yes'):
            qs = qs.filter(show_on_kiosk=True)
        live = [n for n in qs.order_by('-created_at') if n.is_live(today)]
        return Response(NoticeSerializer(live, many=True).data)


class BellDeviceViewSet(viewsets.ModelViewSet):
    queryset = BellDevice.objects.all()
    serializer_class = BellDeviceSerializer
    permission_classes = [IsAuthenticated]
    lookup_field = 'device_id'
    lookup_url_kwarg = 'device_id'

    def get_object(self):
        try:
            return BellDevice.objects.get(pk=self.kwargs.get('device_id'))
        except (BellDevice.DoesNotExist, ValueError):
            return super().get_object()

    @action(detail=False, methods=['post'], url_path='heartbeat')
    def heartbeat(self, request):
        device_id = str(request.data.get('device_id', ''))[:100]
        if not device_id:
            return Response({'detail': 'device_id required.'},
                            status=status.HTTP_400_BAD_REQUEST)
        dev, _ = BellDevice.objects.get_or_create(device_id=device_id)
        for f in ('name', 'location'):
            if f in request.data:
                setattr(dev, f, str(request.data[f])[:100])
        if 'is_bell_device' in request.data:
            dev.is_bell_device = bool(request.data['is_bell_device'])
        dev.is_online = True
        dev.last_seen = timezone.now()
        dev.save()
        return Response(BellDeviceSerializer(dev).data)


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def server_time(request):
    s = _settings()
    now, tz = _now_in_tz(s.timezone)
    is_hol, hol_name = _is_holiday(now.date())
    is_work, _day_name = _is_working_day(now.weekday() + 1 if now.weekday() < 6 else 0
                                         if False else (now.weekday() + 1) % 7)
    # Python weekday(): Mon=0..Sun=6 -> convert to 0=Sunday..6=Saturday
    weekday_0sun = (now.weekday() + 1) % 7
    is_work, day_name = _is_working_day(weekday_0sun)
    return Response({
        'server_time': now.isoformat(),
        'timestamp': now.timestamp(),
        'date': now.date().isoformat(),
        'time': now.time().isoformat(timespec='seconds'),
        'weekday': weekday_0sun,
        'day_name': day_name,
        'timezone': s.timezone,
        'is_holiday': is_hol,
        'holiday_name': hol_name,
        'is_working_day': is_work,
        'bell_enabled': s.is_enabled,
    })


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def today_schedule(request):
    s = _settings()
    now, _tz = _now_in_tz(s.timezone)
    weekday_0sun = (now.weekday() + 1) % 7
    special, qs = _schedule_scope()
    is_hol, hol_name = _is_holiday(now.date())
    is_work, _ = _is_working_day(weekday_0sun)
    bells = [b for b in qs if weekday_0sun in (b.days or [])]
    bells.sort(key=lambda b: (b.start_time.hour, b.start_time.minute, b.start_time.second))
    played_ids = set(
        BellExecutionLog.objects.filter(
            execution_date=now.date(), status='PLAYED',
            trigger_type__in=('AUTOMATIC', 'MANUAL'),
        ).values_list('bell_schedule_id', flat=True)
    )
    data = BellScheduleSerializer(bells, many=True, context={'request': request}).data
    # next bell
    next_bell = None
    for b, raw in zip(bells, data):
        st = b.start_time
        if (st.hour, st.minute, st.second) >= (now.hour, now.minute, now.second) and b.id not in played_ids:
            next_bell = raw
            break
    return Response({
        'date': now.date().isoformat(),
        'weekday': weekday_0sun,
        'server_time': now.isoformat(),
        'is_holiday': is_hol,
        'holiday_name': hol_name,
        'is_working_day': is_work,
        'bell_enabled': s.is_enabled,
        'special_schedule': SpecialScheduleSerializer(special).data if special else None,
        'bells': data,
        'played_ids': sorted(played_ids),
        'next': next_bell,
        'suppressed': (not s.is_enabled) or is_hol or (not is_work),
        'suppress_reason': (
            'Bell disabled' if not s.is_enabled else
            ('Holiday: ' + hol_name if is_hol else ('Non-working day' if not is_work else ''))
        ),
    })


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def next_bell(request):
    # Alias kept for API docs; routed to today_schedule which includes `next`.
    return today_schedule(request)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def ring_bell(request):
    """Manual ring: {schedule_id? | name?, device_id?, remarks?} + emergency flag."""
    if request.user.role not in RING_ROLES:
        raise PermissionDenied('You do not have permission to ring the bell.')
    sched = None
    sid = request.data.get('schedule_id') or request.data.get('id')
    if sid:
        try:
            sched = BellSchedule.objects.select_related('sound').get(pk=sid)
        except BellSchedule.DoesNotExist:
            return Response({'detail': 'Schedule not found.'}, status=status.HTTP_404_NOT_FOUND)
        if _played_today(sched):
            return Response({'detail': 'This bell already played today.'},
                            status=status.HTTP_400_BAD_REQUEST)
        if _time_passed_today(sched):
            return Response({'detail': 'Bell time already passed.'},
                            status=status.HTTP_400_BAD_REQUEST)
    name = request.data.get('name') or (sched.name if sched else 'Manual Bell')
    sound_name = sched.sound.name if sched and sched.sound else request.data.get('sound_name', '')
    log = BellExecutionLog.objects.create(
        bell_schedule=sched, bell_name=name,
        scheduled_time=sched.start_time if sched else None,
        execution_date=timezone.localdate(), trigger_type='MANUAL', status='PLAYED',
        sound_name=sound_name or '',
        device_id=str(request.data.get('device_id', ''))[:100],
        remarks=str(request.data.get('remarks', ''))[:255],
    )
    return Response({
        'id': sched.id if sched else None,
        'name': name,
        'sound_name': sound_name,
        'execution_log_id': log.id,
        'triggered_at': log.triggered_at.isoformat(),
    })


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def test_bell(request):
    if request.user.role not in RING_ROLES:
        raise PermissionDenied('You do not have permission to test the bell.')
    sched = None
    sid = request.data.get('schedule_id') or request.data.get('id')
    if sid:
        try:
            sched = BellSchedule.objects.select_related('sound').get(pk=sid)
        except BellSchedule.DoesNotExist:
            return Response({'detail': 'Schedule not found.'}, status=status.HTTP_404_NOT_FOUND)
    sound_name = ''
    if sched and sched.sound:
        sound_name = sched.sound.name
    else:
        sound_name = request.data.get('sound_name', '')
    log = BellExecutionLog.objects.create(
        bell_schedule=sched, bell_name=(sched.name if sched else request.data.get('name', 'Test Bell')),
        scheduled_time=sched.start_time if sched else None,
        execution_date=timezone.localdate(), trigger_type='TEST', status='PLAYED',
        sound_name=sound_name or '',
        device_id=str(request.data.get('device_id', ''))[:100],
        remarks='Test ring',
    )
    return Response({'execution_log_id': log.id, 'sound_name': sound_name, 'triggered_at': log.triggered_at.isoformat()})


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def emergency_bell(request):
    if request.user.role not in MANAGE_ROLES:
        raise PermissionDenied('Only admins/accountants can trigger the emergency bell.')
    s = _settings()
    sound_name = 'Emergency Bell'
    try:
        em = BellSound.objects.filter(sound_type='EMERGENCY', is_active=True).first()
        if em:
            sound_name = em.name
    except Exception:
        pass
    log = BellExecutionLog.objects.create(
        bell_schedule=None, bell_name=request.data.get('name', 'Emergency Bell'),
        scheduled_time=None, execution_date=timezone.localdate(),
        trigger_type='EMERGENCY', status='PLAYED', sound_name=sound_name,
        device_id=str(request.data.get('device_id', ''))[:100],
        remarks=str(request.data.get('remarks', 'Emergency'))[:255],
    )
    return Response({'name': log.bell_name, 'sound_name': sound_name,
                     'execution_log_id': log.id, 'triggered_at': log.triggered_at.isoformat()})


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def claim_and_log(request):
    """Atomic duplicate-prevention: backend claims (schedule, date) once.
    Body: {schedule_id, scheduled_time?, device_id?, trigger_type?='AUTOMATIC'}
    Returns {claimed: bool, log_id?}. Only first caller gets claimed=True.
    """
    sid = request.data.get('schedule_id') or request.data.get('id')
    if not sid:
        return Response({'detail': 'schedule_id required.'}, status=status.HTTP_400_BAD_REQUEST)
    try:
        sched = BellSchedule.objects.select_related('sound').get(pk=sid)
    except BellSchedule.DoesNotExist:
        return Response({'detail': 'Schedule not found.'}, status=status.HTTP_404_NOT_FOUND)
    s = _settings()
    now, _tz = _now_in_tz(s.timezone)
    today = now.date()
    trig = str(request.data.get('trigger_type', 'AUTOMATIC')).upper()
    if trig not in ('AUTOMATIC', 'MANUAL', 'TEST', 'EMERGENCY'):
        trig = 'AUTOMATIC'
    if trig == 'MANUAL':
        if _played_today(sched):
            return Response({'claimed': False, 'reason': 'duplicate'})
        if _time_passed_today(sched):
            return Response({'claimed': False, 'reason': 'time-passed'})
    if trig == 'AUTOMATIC':
        exists = BellExecutionLog.objects.filter(
            bell_schedule=sched, execution_date=today, status='PLAYED',
            trigger_type__in=('AUTOMATIC', 'MANUAL')).exists()
        if exists:
            return Response({'claimed': False, 'reason': 'duplicate'})
        # holiday / working-day suppression (server authoritative)
        weekday_0sun = (now.weekday() + 1) % 7
        is_hol, hol_name = _is_holiday(today)
        is_work, _ = _is_working_day(weekday_0sun)
        if not s.is_enabled or is_hol or not is_work or not sched.is_active:
            reason = ('disabled' if not s.is_enabled else
                      ('holiday:' + hol_name if is_hol else ('non-working-day' if not is_work else 'inactive')))
            BellExecutionLog.objects.create(
                bell_schedule=sched, bell_name=sched.name, scheduled_time=sched.start_time,
                execution_date=today, trigger_type='AUTOMATIC',
                status=('SKIPPED_HOLIDAY' if is_hol else
                        'SKIPPED_WEEKEND' if not is_work else 'SKIPPED_INACTIVE'),
                sound_name=sched.sound.name if sched.sound else '',
                device_id=str(request.data.get('device_id', ''))[:100], remarks=reason[:255])
            return Response({'claimed': False, 'reason': reason})
        if weekday_0sun not in (sched.days or []):
            return Response({'claimed': False, 'reason': 'not-scheduled-today'})
    log = BellExecutionLog.objects.create(
        bell_schedule=sched, bell_name=sched.name, scheduled_time=sched.start_time,
        execution_date=today, trigger_type=trig, status='PLAYED',
        sound_name=sched.sound.name if sched.sound else '',
        device_id=str(request.data.get('device_id', ''))[:100],
        remarks=str(request.data.get('remarks', ''))[:255])
    return Response({'claimed': True, 'log_id': log.id, 'triggered_at': log.triggered_at.isoformat()})


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def report_summary(request):
    """Bell execution report: totals grouped by trigger/status + per-day counts."""
    from django.db.models import Count
    from apps.school.dates import parse_date_value as parse_date
    s = _settings()
    now, _tz = _now_in_tz(s.timezone)
    d_to = parse_date(request.query_params.get('to') or '') or now.date()
    d_from = parse_date(request.query_params.get('from') or '') or (d_to - timedelta(days=30))
    qs = BellExecutionLog.objects.filter(execution_date__gte=d_from, execution_date__lte=d_to)
    return Response({
        'from': d_from.isoformat(), 'to': d_to.isoformat(),
        'total': qs.count(),
        'by_trigger': list(qs.values('trigger_type').annotate(count=Count('id')).order_by('-count')),
        'by_status': list(qs.values('status').annotate(count=Count('id')).order_by('-count')),
        'per_day': list(qs.values('execution_date').annotate(
            total=Count('id')).order_by('execution_date')),
    })


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def report_export(request):
    """Download execution history as CSV (?from=&to=)."""
    import csv
    from django.http import HttpResponse
    from apps.school.dates import parse_date_value as parse_date
    s = _settings()
    now, _tz = _now_in_tz(s.timezone)
    d_to = parse_date(request.query_params.get('to') or '') or now.date()
    d_from = parse_date(request.query_params.get('from') or '') or (d_to - timedelta(days=30))
    qs = BellExecutionLog.objects.filter(
        execution_date__gte=d_from, execution_date__lte=d_to).order_by('-triggered_at')[:5000]
    resp = HttpResponse(content_type='text/csv')
    resp['Content-Disposition'] = f'attachment; filename="ghanti-report-{d_from}-{d_to}.csv"'
    w = csv.writer(resp)
    w.writerow(['bell_name', 'scheduled_time', 'execution_date', 'triggered_at',
                'trigger_type', 'status', 'sound_name', 'device_id', 'remarks'])
    for log in qs:
        w.writerow([log.bell_name, log.scheduled_time, log.execution_date,
                    log.triggered_at.isoformat(), log.trigger_type, log.status,
                    log.sound_name, log.device_id, log.remarks])
    return resp


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def week_calendar(request):
    """Upcoming N-day calendar preview with holiday/working-day flags + bells."""
    from apps.school.dates import parse_date_value as parse_date
    s = _settings()
    now, _tz = _now_in_tz(s.timezone)
    try:
        days_n = max(1, min(31, int(request.query_params.get('days', 7))))
    except Exception:
        days_n = 7
    start = parse_date(request.query_params.get('start') or '') or now.date()
    special, qs = _schedule_scope()
    all_bells = list(qs)
    out = []
    for i in range(days_n):
        d = start + timedelta(days=i)
        wd = (d.weekday() + 1) % 7
        is_hol, hol_name = _is_holiday(d)
        is_work, day_name = _is_working_day(wd)
        bells = sorted([b for b in all_bells if wd in (b.days or [])],
                       key=lambda b: (b.start_time.hour, b.start_time.minute))
        out.append({
            'date': d.isoformat(), 'weekday': wd, 'day_name': day_name,
            'is_holiday': is_hol, 'holiday_name': hol_name,
            'is_working_day': is_work,
            'bell_off': (not s.is_enabled) or is_hol or (not is_work),
            'bells': BellScheduleSerializer(bells, many=True,
                                            context={'request': request}).data,
        })
    return Response({'start': start.isoformat(), 'days': out,
                     'special_schedule': SpecialScheduleSerializer(special).data if special else None})


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def schedules_bulk_toggle(request):
    _check_manage(request)
    ids = request.data.get('ids') or []
    is_active = bool(request.data.get('is_active', True))
    n = BellSchedule.objects.filter(pk__in=ids).update(is_active=is_active)
    return Response({'updated': n, 'is_active': is_active})


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def schedule_duplicate(request, pk):
    _check_manage(request)
    try:
        src = BellSchedule.objects.get(pk=pk)
    except BellSchedule.DoesNotExist:
        return Response({'detail': 'Schedule not found.'}, status=status.HTTP_404_NOT_FOUND)
    copy = BellSchedule.objects.create(
        name=f"{src.name} (copy)", bell_type=src.bell_type,
        start_time=src.start_time, end_time=src.end_time,
        days=list(src.days or []), sound=src.sound, duration=src.duration,
        is_active=False, priority=src.priority, remarks=src.remarks,
        special_schedule=src.special_schedule)
    return Response(BellScheduleSerializer(copy, context={'request': request}).data,
                    status=status.HTTP_201_CREATED)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def schedules_copy_to_special(request):
    """Copy normal-schedule bells into a special schedule (creates active copies)."""
    _check_manage(request)
    ids = request.data.get('ids') or []
    special_id = request.data.get('special_schedule')
    if not special_id:
        return Response({'detail': 'special_schedule required.'},
                        status=status.HTTP_400_BAD_REQUEST)
    try:
        sp = SpecialSchedule.objects.get(pk=special_id)
    except SpecialSchedule.DoesNotExist:
        return Response({'detail': 'Special schedule not found.'},
                        status=status.HTTP_404_NOT_FOUND)
    created = []
    for src in BellSchedule.objects.filter(pk__in=ids):
        copy = BellSchedule.objects.create(
            name=src.name, bell_type=src.bell_type, start_time=src.start_time,
            end_time=src.end_time, days=list(src.days or []), sound=src.sound,
            duration=src.duration, is_active=True, priority=src.priority,
            remarks=src.remarks, special_schedule=sp)
        created.append(copy.id)
    return Response({'created': len(created), 'schedule_ids': created,
                     'special_schedule': sp.id})


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def generate_from_routine(request):
    """Create BellSchedule rows from the school class Routine (TimeSlots).

    Maps Routine.day (Sun..Sat) + time_slot start/end to bells.
    Skips slots that already have a bell at the same start-time + day.
    """
    _check_manage(request)
    from apps.school.models import Routine
    day_map = {'Sun': 0, 'Mon': 1, 'Tue': 2, 'Wed': 3, 'Thu': 4, 'Fri': 5, 'Sat': 6}
    created, skipped = [], 0
    routines = Routine.objects.select_related('time_slot', 'class_room', 'section').all()
    for r in routines:
        wd = day_map.get(getattr(r, 'day', ''))
        slot = getattr(r, 'time_slot', None)
        if wd is None or slot is None or not getattr(slot, 'start_time', None):
            skipped += 1
            continue
        clash = BellSchedule.objects.filter(
            start_time=slot.start_time, special_schedule__isnull=True)
        clash_ids = [b.id for b in clash
                     if wd in (b.days or [])]
        if clash_ids:
            skipped += 1
            continue
        room = getattr(r, 'class_room', None)
        room_name = (getattr(room, 'name', None) or getattr(room, 'title', None)
                     or f"Class {getattr(r, 'class_room_id', '')}").strip()
        sec = getattr(r, 'section', None)
        sec_name = (getattr(sec, 'name', None) or '') if sec else ''
        label = f"{room_name}{(' ' + sec_name) if sec_name else ''}".strip()
        teacher = getattr(r, 'teacher', None)
        teacher_name = ''
        try:
            teacher_name = ((getattr(teacher, 'get_full_name', lambda: '')() or '')
                            or getattr(teacher, 'username', '') or '')
        except Exception:
            teacher_name = ''
        sched = BellSchedule.objects.create(
            name=f"{label} — {getattr(r, 'subject', '')}".strip(' —'),
            bell_type='BREAK' if getattr(slot, 'is_break', False) else 'PERIOD',
            start_time=slot.start_time,
            end_time=getattr(slot, 'end_time', None),
            days=[wd], duration=5, is_active=True,
            remarks=f"Auto from routine: {teacher_name} {getattr(r, 'room', '')}".strip(),
        )
        created.append(sched.id)
    return Response({'created': len(created), 'skipped': skipped,
                     'schedule_ids': created})


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def health(request):
    """Bell subsystem status (JSON)."""
    s = _settings()
    now, _tz = _now_in_tz(s.timezone)
    return Response({
        'status': 'ok', 'app': 'schoolSoftware-bell',
        'server_time': now.isoformat(), 'timezone': s.timezone,
        'bell_enabled': s.is_enabled,
        'schedules': BellSchedule.objects.filter(is_active=True).count(),
        'sounds': BellSound.objects.filter(is_active=True).count(),
        'special_active': SpecialSchedule.objects.filter(is_active=True).count(),
        'notices': Notice.objects.filter(is_active=True).count(),
        'rung_today': BellExecutionLog.objects.filter(
            execution_date=now.date(), status='PLAYED').count(),
    })
