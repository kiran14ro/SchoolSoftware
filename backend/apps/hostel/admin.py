from django.contrib import admin
from .models import HostelBuilding, HostelRoom, HostelBed, HostelAllocation, HostelFoodMenu, HostelAttendance


@admin.register(HostelBuilding)
class HostelBuildingAdmin(admin.ModelAdmin):
    list_display = ['name', 'code', 'type', 'floored', 'warden_name', 'is_active']
    list_filter = ['type', 'is_active']
    search_fields = ['name', 'code', 'warden_name']


@admin.register(HostelRoom)
class HostelRoomAdmin(admin.ModelAdmin):
    list_display = ['building', 'room_no', 'floor', 'capacity', 'current_occupants', 'room_type', 'is_active']
    list_filter = ['building', 'room_type', 'is_active']
    search_fields = ['room_no']


@admin.register(HostelBed)
class HostelBedAdmin(admin.ModelAdmin):
    list_display = ['room', 'bed_no', 'is_occupied']
    list_filter = ['is_occupied']
    search_fields = ['bed_no', 'room__room_no']


@admin.register(HostelAllocation)
class HostelAllocationAdmin(admin.ModelAdmin):
    list_display = ['student', 'building', 'room', 'bed', 'start_date', 'end_date', 'is_active']
    list_filter = ['is_active', 'building', 'academic_year']
    search_fields = ['student__admission_no', 'student__first_name', 'remarks']


@admin.register(HostelFoodMenu)
class HostelFoodMenuAdmin(admin.ModelAdmin):
    list_display = ['day_of_week', 'meal_type', 'menu_item']
    list_filter = ['day_of_week', 'meal_type']
    search_fields = ['menu_item']


@admin.register(HostelAttendance)
class HostelAttendanceAdmin(admin.ModelAdmin):
    list_display = ['student', 'date', 'status', 'in_time', 'out_time']
    list_filter = ['status', 'date']
    search_fields = ['student__admission_no', 'student__first_name', 'remarks']
