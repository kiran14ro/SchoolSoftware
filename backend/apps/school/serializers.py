from rest_framework import serializers
from .models import (
    SchoolProfile, FiscalYear, Holiday, WorkingDay,
    TimeSlot, Session, Routine, Branch, QuickAction
)


class SchoolProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = SchoolProfile
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at']

    def to_internal_value(self, data):
        result = super().to_internal_value(data)
        return result

    def validate_logo(self, value):
        if isinstance(value, str) and (value.startswith('/') or value.startswith('http')):
            raise serializers.ValidationError("Upload a valid image file.")
        return value

    def validate_water_mark(self, value):
        if isinstance(value, str) and (value.startswith('/') or value.startswith('http')):
            raise serializers.ValidationError("Upload a valid image file.")
        return value

    def validate_principal_signature(self, value):
        return self._validate_signature(value)

    def validate_vice_principal_signature(self, value):
        return self._validate_signature(value)

    def validate_accountant_signature(self, value):
        return self._validate_signature(value)

    def _validate_signature(self, value):
        if isinstance(value, str) and (value.startswith('/') or value.startswith('http')):
            raise serializers.ValidationError("Upload a valid image file.")
        if value is not None:
            import os
            ext = os.path.splitext(value.name)[1].lower()
            if ext not in ('.png', '.jpg', '.jpeg', '.webp'):
                raise serializers.ValidationError("Only PNG, JPG, JPEG or WebP images are allowed.")
            if value.size > 2 * 1024 * 1024:
                raise serializers.ValidationError("Signature image must be under 2MB.")
        return value


class FiscalYearSerializer(serializers.ModelSerializer):
    class Meta:
        model = FiscalYear
        fields = '__all__'
        read_only_fields = ['created_at']

    def validate(self, data):
        if not data.get('start_date') and not data.get('start_date_bs'):
            raise serializers.ValidationError({'start_date': 'Either start_date or start_date_bs is required.'})
        if not data.get('end_date') and not data.get('end_date_bs'):
            raise serializers.ValidationError({'end_date': 'Either end_date or end_date_bs is required.'})
        return data


class HolidaySerializer(serializers.ModelSerializer):
    class Meta:
        model = Holiday
        fields = '__all__'
        read_only_fields = ['created_at']

    def validate(self, data):
        if not data.get('date') and not data.get('date_bs'):
            raise serializers.ValidationError({'date': 'Either date or date_bs is required.'})
        return data


class WorkingDaySerializer(serializers.ModelSerializer):
    class Meta:
        model = WorkingDay
        fields = '__all__'


class TimeSlotSerializer(serializers.ModelSerializer):
    class Meta:
        model = TimeSlot
        fields = '__all__'


class SessionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Session
        fields = '__all__'


class RoutineSerializer(serializers.ModelSerializer):
    class Meta:
        model = Routine
        fields = '__all__'


class BranchSerializer(serializers.ModelSerializer):
    class Meta:
        model = Branch
        fields = '__all__'


class QuickActionSerializer(serializers.ModelSerializer):
    class Meta:
        model = QuickAction
        fields = '__all__'
        read_only_fields = ['created_at']
