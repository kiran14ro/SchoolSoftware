from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    BellSoundViewSet, BellScheduleViewSet, BellSettingsViewSet,
    BellExecutionLogViewSet, SpecialScheduleViewSet,
    NoticeViewSet, BellDeviceViewSet,
    server_time, today_schedule, next_bell, ring_bell, test_bell,
    emergency_bell, claim_and_log,
    report_summary, report_export, week_calendar,
    schedules_bulk_toggle, schedule_duplicate, schedules_copy_to_special,
    generate_from_routine, health,
)

router = DefaultRouter()
router.register(r'sounds', BellSoundViewSet)
router.register(r'schedules', BellScheduleViewSet)
router.register(r'settings', BellSettingsViewSet, basename='bell-settings')
router.register(r'history', BellExecutionLogViewSet, basename='bell-history')
router.register(r'special-schedules', SpecialScheduleViewSet)
router.register(r'notices', NoticeViewSet, basename='bell-notices')
router.register(r'devices', BellDeviceViewSet, basename='bell-devices')

urlpatterns = [
    # custom actions BEFORE router (else 'bulk-toggle' is mistaken for a pk)
    path('schedules/bulk-toggle/', schedules_bulk_toggle, name='bell-bulk-toggle'),
    path('schedules/copy-to-special/', schedules_copy_to_special,
         name='bell-copy-to-special'),
    path('schedules/<int:pk>/duplicate/', schedule_duplicate, name='bell-duplicate'),
    path('', include(router.urls)),
    path('server-time/', server_time, name='bell-server-time'),
    path('today/', today_schedule, name='bell-today'),
    path('next/', today_schedule, name='bell-next'),
    path('ring/', ring_bell, name='bell-ring'),
    path('test/', test_bell, name='bell-test'),
    path('emergency/', emergency_bell, name='bell-emergency'),
    path('claim/', claim_and_log, name='bell-claim'),
    path('reports/summary/', report_summary, name='bell-report-summary'),
    path('reports/export/', report_export, name='bell-report-export'),
    path('calendar/', week_calendar, name='bell-calendar'),
    path('routine/generate-bells/', generate_from_routine,
         name='bell-routine-generate'),
    path('health/', health, name='bell-health'),
]
