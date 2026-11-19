from django.contrib import admin
from .models import BellSound, BellSchedule, BellSettings, BellExecutionLog, SpecialSchedule, Notice, BellDevice


@admin.register(BellSound)
class BellSoundAdmin(admin.ModelAdmin):
    list_display = ['name', 'sound_type', 'is_default', 'is_active', 'default_duration']
    list_filter = ['sound_type', 'is_default', 'is_active']
    search_fields = ['name']


@admin.register(SpecialSchedule)
class SpecialScheduleAdmin(admin.ModelAdmin):
    list_display = ['name', 'is_active', 'priority', 'start_date', 'end_date']
    list_filter = ['is_active']
    search_fields = ['name']


@admin.register(BellSchedule)
class BellScheduleAdmin(admin.ModelAdmin):
    list_display = ['name', 'bell_type', 'start_time', 'is_active', 'priority', 'special_schedule']
    list_filter = ['bell_type', 'is_active', 'special_schedule']
    search_fields = ['name', 'remarks']


@admin.register(BellSettings)
class BellSettingsAdmin(admin.ModelAdmin):
    list_display = ['is_enabled', 'master_volume', 'timezone', 'auto_start']


@admin.register(BellExecutionLog)
class BellExecutionLogAdmin(admin.ModelAdmin):
    list_display = ['bell_name', 'scheduled_time', 'execution_date', 'trigger_type', 'status', 'triggered_at']
    list_filter = ['trigger_type', 'status', 'execution_date']
    search_fields = ['bell_name', 'sound_name']


@admin.register(Notice)
class NoticeAdmin(admin.ModelAdmin):
    list_display = ['title', 'notice_type', 'is_active', 'show_on_kiosk', 'start_date', 'end_date']
    list_filter = ['notice_type', 'is_active', 'show_on_kiosk']
    search_fields = ['title', 'message']


@admin.register(BellDevice)
class BellDeviceAdmin(admin.ModelAdmin):
    list_display = ['device_id', 'name', 'location', 'is_bell_device', 'is_online', 'last_seen']
    list_filter = ['is_bell_device', 'is_online']
    search_fields = ['device_id', 'name', 'location']
