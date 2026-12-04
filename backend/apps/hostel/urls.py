from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    HostelBuildingViewSet,
    HostelRoomViewSet,
    HostelBedViewSet,
    HostelAllocationViewSet,
    HostelFoodMenuViewSet,
    HostelAttendanceViewSet,
    HostelFeeSetupViewSet,
    HostelDashboardViewSet,
)

router = DefaultRouter()
router.register(r'buildings', HostelBuildingViewSet)
router.register(r'rooms', HostelRoomViewSet)
router.register(r'beds', HostelBedViewSet)
router.register(r'allocations', HostelAllocationViewSet)
router.register(r'food-menu', HostelFoodMenuViewSet)
router.register(r'food-menus', HostelFoodMenuViewSet, basename='hostel-food-menu-legacy')
router.register(r'attendance', HostelAttendanceViewSet)
router.register(r'attendances', HostelAttendanceViewSet, basename='hostel-attendance-legacy')
router.register(r'fee-setups', HostelFeeSetupViewSet)
# Computes a nested occupancy report rather than a queryset, so the router needs
# the name spelled out.
router.register(r'occupancy', HostelDashboardViewSet, basename='hostel-occupancy')

urlpatterns = [
    path('', include(router.urls)),
]
