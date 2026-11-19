from django.contrib import admin
from .models import Attendance, LeaveRequest, HolidayAssignment


@admin.register(Attendance)
class AttendanceAdmin(admin.ModelAdmin):
    list_display = ['student', 'teacher', 'date', 'status', 'check_in', 'check_out', 'is_student']
    list_filter = ['status', 'is_student', 'date']
    search_fields = ['student__first_name', 'student__last_name', 'remarks']


@admin.register(LeaveRequest)
class LeaveRequestAdmin(admin.ModelAdmin):
    list_display = ['student', 'employee', 'leave_type', 'start_date', 'end_date', 'status']
    list_filter = ['leave_type', 'status']
    search_fields = ['reason', 'student__first_name', 'student__last_name']


@admin.register(HolidayAssignment)
class HolidayAssignmentAdmin(admin.ModelAdmin):
    list_display = ['class_room', 'date', 'reason']
    list_filter = ['date']
    search_fields = ['reason', 'class_room__name']
