from django.contrib import admin
from .models import (
    SchoolProfile, FiscalYear, Holiday, WorkingDay,
    TimeSlot, Session, Routine, Branch
)


@admin.register(SchoolProfile)
class SchoolProfileAdmin(admin.ModelAdmin):
    list_display = ['name', 'phone', 'email', 'school_type', 'medium', 'shift']
    search_fields = ['name', 'phone', 'email']


@admin.register(FiscalYear)
class FiscalYearAdmin(admin.ModelAdmin):
    list_display = ['name', 'start_date', 'end_date', 'is_current']
    list_filter = ['is_current']
    search_fields = ['name']


@admin.register(Holiday)
class HolidayAdmin(admin.ModelAdmin):
    list_display = ['name', 'date', 'is_optional']
    list_filter = ['is_optional']
    search_fields = ['name']


@admin.register(WorkingDay)
class WorkingDayAdmin(admin.ModelAdmin):
    list_display = ['day_name', 'day_number', 'is_working', 'start_time', 'end_time']
    list_filter = ['is_working']
    search_fields = ['day_name']


@admin.register(TimeSlot)
class TimeSlotAdmin(admin.ModelAdmin):
    list_display = ['name', 'start_time', 'end_time', 'is_break', 'order']
    list_filter = ['is_break']
    search_fields = ['name']


@admin.register(Session)
class SessionAdmin(admin.ModelAdmin):
    list_display = ['name', 'start_time', 'end_time', 'is_active']
    list_filter = ['is_active']
    search_fields = ['name']


@admin.register(Routine)
class RoutineAdmin(admin.ModelAdmin):
    list_display = ['class_room', 'section', 'day', 'time_slot', 'subject', 'teacher']
    list_filter = ['day']
    search_fields = ['subject', 'room']


@admin.register(Branch)
class BranchAdmin(admin.ModelAdmin):
    list_display = ['name', 'phone', 'email', 'is_main', 'is_active']
    list_filter = ['is_main', 'is_active']
    search_fields = ['name', 'phone', 'email']
