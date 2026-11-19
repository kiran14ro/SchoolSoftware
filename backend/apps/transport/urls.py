from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    VehicleViewSet,
    DriverViewSet,
    RouteViewSet,
    StopViewSet,
    TripViewSet,
    TransportAllocationViewSet,
    FuelLogViewSet,
    TransportFeeSetupViewSet,
    TransportSettingViewSet,
    FareSlabViewSet,
)

router = DefaultRouter()
router.register(r'vehicles', VehicleViewSet)
router.register(r'drivers', DriverViewSet)
router.register(r'routes', RouteViewSet)
router.register(r'stops', StopViewSet)
router.register(r'trips', TripViewSet)
router.register(r'transport-allocations', TransportAllocationViewSet)
router.register(r'fuel-logs', FuelLogViewSet)
router.register(r'transport-fee-setups', TransportFeeSetupViewSet)
# The two below have no queryset - one is a singleton and the other computes a
# nested report - so the router is told their names explicitly.
router.register(r'transport-settings', TransportSettingViewSet, basename='transport-setting')
router.register(r'fare-slabs', FareSlabViewSet)

urlpatterns = [
    path('', include(router.urls)),
]
