from django.contrib import admin
from .models import Vehicle, Driver, Route, Stop, Trip, TransportAllocation, FuelLog


@admin.register(Vehicle)
class VehicleAdmin(admin.ModelAdmin):
    list_display = ['vehicle_no', 'model', 'vehicle_type', 'capacity', 'is_active']
    list_filter = ['vehicle_type', 'is_active']
    search_fields = ['vehicle_no', 'model', 'engine_no', 'chassis_no']


@admin.register(Driver)
class DriverAdmin(admin.ModelAdmin):
    list_display = ['name', 'license_no', 'phone', 'is_active']
    list_filter = ['is_active']
    search_fields = ['name', 'license_no', 'phone']


@admin.register(Route)
class RouteAdmin(admin.ModelAdmin):
    list_display = ['name', 'start_point', 'end_point', 'distance_km', 'fare_amount', 'is_active']
    list_filter = ['is_active']
    search_fields = ['name', 'start_point', 'end_point']


@admin.register(Stop)
class StopAdmin(admin.ModelAdmin):
    list_display = ['name', 'route', 'order', 'fare_from_start']
    list_filter = ['route']
    search_fields = ['name']


@admin.register(Trip)
class TripAdmin(admin.ModelAdmin):
    list_display = ['route', 'trip_date', 'departure_time', 'status', 'vehicle', 'driver']
    list_filter = ['status', 'trip_date']
    search_fields = ['route__name', 'notes']


@admin.register(TransportAllocation)
class TransportAllocationAdmin(admin.ModelAdmin):
    list_display = ['student', 'route', 'stop', 'academic_year', 'is_active']
    list_filter = ['is_active', 'academic_year']
    search_fields = ['student__admission_no', 'student__first_name', 'route__name']


@admin.register(FuelLog)
class FuelLogAdmin(admin.ModelAdmin):
    list_display = ['vehicle', 'date', 'quantity_liters', 'fuel_type', 'total_amount']
    list_filter = ['fuel_type', 'date']
    search_fields = ['vehicle__vehicle_no', 'station']
