from rest_framework import serializers
from .models import BellSound, BellSchedule, BellSettings, BellExecutionLog, SpecialSchedule, Notice, BellDevice
import os
from config.serializers import NullSafeRelatedFieldsMixin


class BellSoundSerializer(serializers.ModelSerializer):
    file_url = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = BellSound
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at']

    def get_file_url(self, obj):
        if obj.file:
            request = self.context.get('request')
            try:
                url = obj.file.url
            except Exception:
                return None
            if request:
                return request.build_absolute_uri(url)
            return url
        return None

    def validate_file(self, value):
        if value is None:
            return value
        ext = os.path.splitext(getattr(value, 'name', ''))[1].lower()
        if ext not in ('.mp3', '.wav', '.ogg', '.m4a', '.webm'):
            raise serializers.ValidationError('Only .mp3, .wav, .ogg, .m4a, .webm files are allowed.')
        if getattr(value, 'size', 0) > 10 * 1024 * 1024:
            raise serializers.ValidationError('Bell sound must be under 10MB.')
        return value

    def validate_default_duration(self, value):
        if value is not None and value <= 0:
            raise serializers.ValidationError('Duration must be positive.')
        return value


class SpecialScheduleSerializer(serializers.ModelSerializer):
    class Meta:
        model = SpecialSchedule
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at']


class BellScheduleSerializer(NullSafeRelatedFieldsMixin, serializers.ModelSerializer):
    sound_name = serializers.CharField(source='sound.name', read_only=True)
    sound_file_url = serializers.SerializerMethodField(read_only=True)
    special_name = serializers.CharField(source='special_schedule.name', read_only=True)

    class Meta:
        model = BellSchedule
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at']

    def get_sound_file_url(self, obj):
        if obj.sound and obj.sound.file:
            request = self.context.get('request')
            try:
                url = obj.sound.file.url
            except Exception:
                return None
            if request:
                return request.build_absolute_uri(url)
            return url
        return None

    def validate_days(self, value):
        if not value:
            raise serializers.ValidationError('At least one day is required.')
        if not isinstance(value, list):
            raise serializers.ValidationError('Days must be a list of 0-6.')
        for d in value:
            if d not in (0, 1, 2, 3, 4, 5, 6):
                raise serializers.ValidationError('Each day must be 0 (Sunday) .. 6 (Saturday).')
        return sorted(set(value))

    def validate_duration(self, value):
        if value is not None and value <= 0:
            raise serializers.ValidationError('Duration must be positive.')
        return value

    def validate(self, data):
        start = data.get('start_time') or (self.instance.start_time if self.instance else None)
        end = data.get('end_time', self.instance.end_time if self.instance else None)
        if start and end and end <= start:
            raise serializers.ValidationError({'end_time': 'End time must be after start time.'})
        if not data.get('name', self.instance.name if self.instance else None):
            raise serializers.ValidationError({'name': 'Bell name is required.'})
        allow_dup = True
        try:
            settings_obj = BellSettings.objects.filter(pk=1).first()
            if settings_obj:
                allow_dup = settings_obj.allow_duplicate_time
        except Exception:
            pass
        if not allow_dup and start is not None:
            qs = BellSchedule.objects.filter(start_time=start)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            # only warn for same special-scope
            special = data.get('special_schedule', getattr(self.instance, 'special_schedule', None))
            if special:
                qs = qs.filter(special_schedule=special)
            else:
                qs = qs.filter(special_schedule__isnull=True)
            if qs.exists():
                raise serializers.ValidationError(
                    {'start_time': '⚠ Another bell is already scheduled at this time.'})
        return data


class BellSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = BellSettings
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at']

    def validate_master_volume(self, value):
        if value < 0 or value > 100:
            raise serializers.ValidationError('Volume must be 0-100.')
        return value


class BellExecutionLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = BellExecutionLog
        fields = '__all__'
        read_only_fields = ['triggered_at', 'created_at']


class NoticeSerializer(serializers.ModelSerializer):
    is_live = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = Notice
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at']

    def get_is_live(self, obj):
        try:
            return obj.is_live()
        except Exception:
            return obj.is_active


class BellDeviceSerializer(serializers.ModelSerializer):
    class Meta:
        model = BellDevice
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at']
