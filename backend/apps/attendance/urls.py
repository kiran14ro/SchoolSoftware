from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views

app_name = 'attendance'

router = DefaultRouter()
router.register('attendances', views.AttendanceViewSet)
router.register('leaves', views.LeaveRequestViewSet)
router.register('holidays', views.HolidayAssignmentViewSet)
router.register('summaries', views.AttendanceSummaryViewSet)

urlpatterns = [
    path('', include(router.urls)),
]
