from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    SchoolProfileViewSet, FiscalYearViewSet, HolidayViewSet,
    WorkingDayViewSet, TimeSlotViewSet, SessionViewSet, RoutineViewSet,
    BranchViewSet, QuickActionViewSet
)

router = DefaultRouter()
router.register(r'school-profile', SchoolProfileViewSet, basename='school-profile')
router.register(r'fiscal-years', FiscalYearViewSet)
router.register(r'holidays', HolidayViewSet)
router.register(r'working-days', WorkingDayViewSet)
router.register(r'time-slots', TimeSlotViewSet)
router.register(r'sessions', SessionViewSet)
router.register(r'routines', RoutineViewSet)
router.register(r'branches', BranchViewSet)
router.register(r'quick-actions', QuickActionViewSet)

urlpatterns = [
    path('', include(router.urls)),
]
