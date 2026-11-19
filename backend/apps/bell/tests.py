"""Digital School Bell tests: schedule, suppression, duplicate prevention, manual/test/emergency."""
from datetime import date, time, timedelta
from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from apps.bell.models import BellSound, BellSchedule, BellSettings, BellExecutionLog
from apps.school.models import Holiday, WorkingDay

User = get_user_model()


def _ktm_time(minutes_offset=0):
    """Current Kathmandu time shifted by offset (for future/past bell tests)."""
    from datetime import timedelta
    from django.utils import timezone
    from zoneinfo import ZoneInfo
    return (timezone.now().astimezone(ZoneInfo('Asia/Kathmandu'))
            + timedelta(minutes=minutes_offset)).time().replace(microsecond=0)


class BellTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user(username='belladmin', password='x', role='ADMIN')
        self.c = APIClient()
        self.c.force_authenticate(user=self.admin)
        self.sound, _ = BellSound.objects.get_or_create(
            name='Normal Bell', defaults={'sound_type': 'NORMAL', 'is_default': True})
        # ensure working days exist: Sun-Fri working
        for i, n in enumerate(['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']):
            WorkingDay.objects.update_or_create(day_number=i, defaults={'day_name': n, 'is_working': i != 6})

    def _sched(self, **kw):
        d = dict(name='P1', bell_type='PERIOD', start_time=time(10, 0), days=[0, 1, 2, 3, 4],
                 sound=self.sound, duration=5, is_active=True)
        d.update(kw)
        return BellSchedule.objects.create(**d)

    def test_create_and_play_once(self):
        s = self._sched()
        r1 = self.c.post('/api/bell/claim/', {'schedule_id': s.id, 'device_id': 't1'})
        self.assertTrue(r1.data.get('claimed'), r1.data)
        r2 = self.c.post('/api/bell/claim/', {'schedule_id': s.id, 'device_id': 't2'})
        self.assertFalse(r2.data.get('claimed'))  # duplicate prevented

    def test_inactive_bell_does_not_play(self):
        s = self._sched(is_active=False)
        r = self.c.post('/api/bell/claim/', {'schedule_id': s.id})
        self.assertFalse(r.data.get('claimed'))

    def test_holiday_suppresses(self):
        from django.utils import timezone
        from zoneinfo import ZoneInfo
        today = timezone.now().astimezone(ZoneInfo('Asia/Kathmandu')).date()
        wd = (today.weekday() + 1) % 7
        Holiday.objects.create(name='Test Holiday', date=today)
        s = self._sched(days=[wd])
        r = self.c.post('/api/bell/claim/', {'schedule_id': s.id})
        self.assertFalse(r.data.get('claimed'))
        self.assertIn('holiday', str(r.data.get('reason', '')).lower())

    def test_non_working_day_suppressed(self):
        from django.utils import timezone
        from zoneinfo import ZoneInfo
        today = timezone.now().astimezone(ZoneInfo('Asia/Kathmandu')).date()
        wd = (today.weekday() + 1) % 7
        WorkingDay.objects.filter(day_number=wd).update(is_working=False)
        s = self._sched(days=[wd])
        r = self.c.post('/api/bell/claim/', {'schedule_id': s.id})
        self.assertFalse(r.data.get('claimed'))

    def test_manual_and_test_and_emergency(self):
        s = self._sched(start_time=_ktm_time(30))
        self.assertEqual(self.c.post('/api/bell/ring/', {'schedule_id': s.id}).status_code, 200)
        self.assertEqual(self.c.post('/api/bell/test/', {'schedule_id': s.id}).status_code, 200)
        self.assertEqual(self.c.post('/api/bell/emergency/', {'name': 'Fire Drill'}).status_code, 200)
        types = set(BellExecutionLog.objects.values_list('trigger_type', flat=True))
        self.assertTrue({'MANUAL', 'TEST', 'EMERGENCY'} <= types)

    def test_today_and_server_time(self):
        self.assertEqual(self.c.get('/api/bell/server-time/').status_code, 200)
        r = self.c.get('/api/bell/today/')
        self.assertEqual(r.status_code, 200)
        self.assertIn('bells', r.data)

    def test_special_overrides_normal(self):
        from django.utils import timezone
        from zoneinfo import ZoneInfo
        from apps.bell.models import SpecialSchedule
        today = timezone.now().astimezone(ZoneInfo('Asia/Kathmandu')).date()
        wd = (today.weekday() + 1) % 7
        normal = self._sched(name='Normal P1', days=[wd])
        sp = SpecialSchedule.objects.create(name='Exam Schedule', is_active=True, priority=10,
                                            start_date=today - timedelta(days=1),
                                            end_date=today + timedelta(days=1))
        special_bell = self._sched(name='Exam Start', days=[wd], special_schedule=sp)
        r = self.c.get('/api/bell/today/')
        names = [b['name'] for b in r.data['bells']]
        self.assertIn('Exam Start', names)
        self.assertNotIn('Normal P1', names)


class BellNewFeatureTests(TestCase):
    """Notices, devices, reports, calendar, bulk ops, routine bells, guards."""

    def setUp(self):
        self.admin = User.objects.create_user(username='belladmin2', password='x', role='ADMIN')
        self.teacher = User.objects.create_user(username='bellt', password='x', role='TEACHER')
        self.c = APIClient()
        self.c.force_authenticate(user=self.admin)
        self.t = APIClient()
        self.t.force_authenticate(user=self.teacher)
        self.sound, _ = BellSound.objects.get_or_create(
            name='Normal Bell', defaults={'sound_type': 'NORMAL', 'is_default': True})

    def _sched(self, **kw):
        d = dict(name='PX', bell_type='PERIOD', start_time=_ktm_time(30),
                 days=[1], sound=self.sound, duration=5, is_active=True)
        d.update(kw)
        return BellSchedule.objects.create(**d)

    def test_notice_active_kiosk(self):
        from datetime import timedelta
        from django.utils import timezone
        from zoneinfo import ZoneInfo
        from apps.bell.models import Notice
        today = timezone.now().astimezone(ZoneInfo('Asia/Kathmandu')).date()
        live = Notice.objects.create(title='Live', is_active=True, show_on_kiosk=True)
        Notice.objects.create(title='Hidden', is_active=False, show_on_kiosk=True)
        Notice.objects.create(title='Future', is_active=True, show_on_kiosk=True,
                              start_date=today + timedelta(days=5))
        r = self.c.get('/api/bell/notices/active/', {'kiosk': 1})
        ids = [n['id'] for n in r.data]
        self.assertIn(live.id, ids)
        self.assertEqual(len(ids), 1)
        # teacher (non-manage) cannot create
        r = self.t.post('/api/bell/notices/', {'title': 'Nope'}, format='json')
        self.assertEqual(r.status_code, 403)

    def test_device_heartbeat(self):
        r = self.c.post('/api/bell/devices/heartbeat/',
                        {'device_id': 'd1', 'name': 'PC-1', 'is_bell_device': True},
                        format='json')
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.data['is_online'])
        r = self.c.post('/api/bell/devices/heartbeat/', {}, format='json')
        self.assertEqual(r.status_code, 400)

    def test_report_and_calendar(self):
        from apps.bell.models import BellExecutionLog
        s = self._sched()
        BellExecutionLog.objects.create(
            bell_schedule=s, bell_name=s.name, scheduled_time=s.start_time,
            execution_date=date.today(), trigger_type='AUTOMATIC', status='PLAYED')
        r = self.c.get('/api/bell/reports/summary/')
        self.assertEqual(r.status_code, 200)
        for k in ('total', 'by_trigger', 'by_status', 'per_day'):
            self.assertIn(k, r.data)
        r = self.c.get('/api/bell/reports/export/')
        self.assertEqual(r.status_code, 200)
        self.assertIn('text/csv', r['Content-Type'])
        r = self.c.get('/api/bell/calendar/', {'days': 7})
        self.assertEqual(len(r.data['days']), 7)
        r = self.c.get('/api/bell/health/')
        self.assertEqual(r.data['status'], 'ok')

    def test_bulk_duplicate_copy_clear(self):
        from datetime import time as _t
        from apps.bell.models import SpecialSchedule
        a = self._sched(name='A', start_time=_t(8, 0))
        b = self._sched(name='B', start_time=_t(8, 15))
        r = self.c.post('/api/bell/schedules/bulk-toggle/',
                        {'ids': [a.id, b.id], 'is_active': False}, format='json')
        self.assertEqual(r.data['updated'], 2)
        r = self.c.post(f'/api/bell/schedules/{a.id}/duplicate/', {}, format='json')
        self.assertEqual(r.status_code, 201)
        self.assertFalse(r.data['is_active'])
        sp = SpecialSchedule.objects.create(name='SP1')
        r = self.c.post('/api/bell/schedules/copy-to-special/',
                        {'ids': [a.id], 'special_schedule': sp.id}, format='json')
        self.assertEqual(r.data['created'], 1)
        # teacher cannot bulk-manage
        r = self.t.post('/api/bell/schedules/bulk-toggle/',
                        {'ids': [a.id], 'is_active': True}, format='json')
        self.assertEqual(r.status_code, 403)
        # clear history (manage only)
        from apps.bell.models import BellExecutionLog
        BellExecutionLog.objects.create(
            bell_schedule=a, bell_name=a.name, scheduled_time=a.start_time,
            execution_date=date.today(), trigger_type='TEST', status='PLAYED')
        self.assertEqual(self.t.delete('/api/bell/history/clear/').status_code, 403)
        r = self.c.delete('/api/bell/history/clear/')
        self.assertGreaterEqual(r.data['deleted'], 1)

    def test_completed_and_past_cannot_ring(self):
        s = self._sched()
        self.assertEqual(
            self.c.post('/api/bell/ring/', {'schedule_id': s.id}).status_code, 200)
        r = self.c.post('/api/bell/ring/', {'schedule_id': s.id})
        self.assertEqual(r.status_code, 400)
        self.assertIn('already played', r.data['detail'])
        r = self.c.post(f'/api/bell/schedules/{s.id}/ring/', {}, format='json')
        self.assertEqual(r.status_code, 400)
        r = self.c.post('/api/bell/claim/',
                        {'schedule_id': s.id, 'trigger_type': 'MANUAL'})
        self.assertFalse(r.data.get('claimed'))
        p = self._sched(name='Past', start_time=_ktm_time(-60))
        r = self.c.post('/api/bell/ring/', {'schedule_id': p.id})
        self.assertEqual(r.status_code, 400)
        self.assertIn('already passed', r.data['detail'])

    def test_generate_from_routine(self):
        from apps.school.models import Routine, TimeSlot
        from apps.students.models import ClassRoom
        room = ClassRoom.objects.create(name='Test-9Z')
        slot = TimeSlot.objects.create(name='P9', start_time='09:00:00',
                                       end_time='09:45:00', order=99)
        Routine.objects.create(class_room=room, day='Mon', time_slot=slot,
                               subject='Math', room='101')
        r = self.c.post('/api/bell/periods/generate-bells/', {}, format='json')
        self.assertEqual(r.status_code, 404)
        r = self.c.post('/api/bell/routine/generate-bells/', {}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['created'], 1)
        self.assertTrue(BellSchedule.objects.filter(
            name__contains='Math', days=[1]).exists())
        # second run skips (duplicate)
        r = self.c.post('/api/bell/routine/generate-bells/', {}, format='json')
        self.assertEqual(r.data['created'], 0)
