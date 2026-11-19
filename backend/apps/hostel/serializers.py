import datetime

from rest_framework import serializers
from .models import (
    HostelBuilding, HostelRoom, HostelBed, HostelAllocation, HostelFoodMenu,
    HostelAttendance, HostelFeeSetup,
)


class HostelRoomSerializer(serializers.ModelSerializer):
    """Room plus what the school needs to see at a glance: how many beds exist
    and how many are taken. `current_occupants` is a stored counter that can
    drift, so the live figure is counted from the beds that actually have an
    active student on them."""
    occupied = serializers.SerializerMethodField()
    available = serializers.SerializerMethodField()
    bed_count = serializers.SerializerMethodField()
    building_name = serializers.CharField(source='building.name', read_only=True)

    class Meta:
        model = HostelRoom
        fields = '__all__'
        read_only_fields = ['created_at', 'current_occupants']

    def _occupancy(self, obj):
        if not hasattr(obj, '_occupancy_counts'):
            from .models import HostelAllocation
            taken = set(
                HostelAllocation.objects.filter(
                    room=obj, is_active=True).values_list('bed_id', flat=True)
            )
            total = obj.beds.count()
            obj._occupancy_counts = (len(taken), total)
        return obj._occupancy_counts

    def get_occupied(self, obj):
        return self._occupancy(obj)[0]

    def get_bed_count(self, obj):
        return self._occupancy(obj)[1]

    def get_available(self, obj):
        taken, total = self._occupancy(obj)
        return max(total - taken, 0)


class HostelBuildingSerializer(serializers.ModelSerializer):
    room_count = serializers.SerializerMethodField()

    class Meta:
        model = HostelBuilding
        fields = '__all__'
        read_only_fields = ['created_at']

    def get_room_count(self, obj):
        return obj.rooms.count()


class HostelFeeSetupSerializer(serializers.ModelSerializer):
    building_name = serializers.CharField(source='building.name', read_only=True, default='Whole school')
    fee_head_name = serializers.CharField(source='fee_head.name', read_only=True, default='')

    class Meta:
        model = HostelFeeSetup
        fields = ['id', 'academic_year', 'building', 'room_type', 'component',
                  'amount', 'frequency', 'fee_head', 'is_active',
                  'building_name', 'fee_head_name', 'created_at', 'updated_at']
        read_only_fields = ['created_at', 'updated_at', 'building_name', 'fee_head_name']

    def validate(self, data):
        building = data.get('building')
        room_type = data.get('room_type', '')
        if building is None and room_type:
            # A room-type rate without a building is ambiguous - whose dormitory?
            raise serializers.ValidationError(
                'Choose the building this room type belongs to.')
        if data.get('amount') is not None and data['amount'] < 0:
            raise serializers.ValidationError('The amount cannot be negative.')
        return data


class HostelBedSerializer(serializers.ModelSerializer):
    student_name = serializers.SerializerMethodField()
    is_free = serializers.SerializerMethodField()

    class Meta:
        model = HostelBed
        fields = '__all__'

    def _occupant(self, obj):
        if not hasattr(obj, '_occupant'):
            alloc = obj.allocations.filter(is_active=True).select_related('student').first()
            obj._occupant = alloc
        return obj._occupant

    def get_student_name(self, obj):
        alloc = self._occupant(obj)
        return alloc.student.full_name if alloc else None

    def get_is_free(self, obj):
        """Whether the bed can be allotted. Reads the allocations rather than the
        is_occupied flag, which can be left stale after a student moves out."""
        return self._occupant(obj) is None


class HostelAllocationSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.full_name', read_only=True)
    admission_no = serializers.CharField(source='student.admission_no', read_only=True)
    building_name = serializers.CharField(source='building.name', read_only=True)
    room_label = serializers.SerializerMethodField()
    bed_no = serializers.CharField(source='bed.bed_no', read_only=True)
    charges = serializers.SerializerMethodField()
    student_class = serializers.CharField(source='student.current_class.name', read_only=True, default='')
    section = serializers.CharField(source='student.section.name', read_only=True, default='')
    # A friendly conflict message in place of the database's. Field validation
    # runs before the object's, so this catches the clash and explains it; the
    # unique constraint is still the backstop for two requests landing at the
    # same moment, and it should stay.
    bed = serializers.PrimaryKeyRelatedField(
        queryset=HostelBed.objects.all(), error_messages={
            'unique': 'That bed is already taken for this session.'})

    class Meta:
        model = HostelAllocation
        fields = '__all__'
        read_only_fields = ['created_at']

    def get_room_label(self, obj):
        return f'{obj.building.code}-{obj.room.room_no}' if obj.building_id and obj.room_id else ''

    def get_charges(self, obj):
        """What this resident owes, broken into components, so the allocation
        screen can show the figure before anyone is billed."""
        from apps.fees.accommodation import resolve_hostel_components
        comps = resolve_hostel_components(obj, obj.academic_year)
        return {
            'components': comps,
            'total': round(sum(float(c['amount']) for c in comps), 2),
        }

    def validate_bed(self, value):
        """
        Refuse a bed that is already taken, with the name of who has it.

        The window is compared too: a bed freed on the 10th can be allotted to
        someone arriving on the 11th, so only overlapping dates are a clash.
        """
        if not self.initial_data.get('academic_year') and not getattr(
                self.instance, 'academic_year_id', None):
            return value  # nothing to check against yet

        year_id = (self.initial_data.get('academic_year')
                   or getattr(self.instance, 'academic_year_id', None))
        try:
            year_id = int(year_id)
        except (TypeError, ValueError):
            return value

        start = self.initial_data.get('start_date') or getattr(self.instance, 'start_date', None)
        end = self.initial_data.get('end_date') or getattr(self.instance, 'end_date', None)
        if start:
            start = datetime.date.fromisoformat(str(start)[:10])
        if end:
            end = datetime.date.fromisoformat(str(end)[:10])
        if start and end and end < start:
            raise serializers.ValidationError('The end date cannot be before the start date.')

        others = HostelAllocation.objects.filter(
            bed=value, academic_year_id=year_id, is_active=True).select_related('student')
        if self.instance:
            others = others.exclude(pk=self.instance.pk)

        for other in others:
            o_start, o_end = other.start_date, other.end_date
            if start and o_end and start > o_end:
                continue
            if end and o_start and end < o_start:
                continue
            raise serializers.ValidationError(
                f'Bed {value.bed_no} is already allotted to {other.student.full_name} '
                f'for that period.')

        return value

    def validate(self, data):
        student = data.get('student') or getattr(self.instance, 'student', None)
        year = data.get('academic_year') or getattr(self.instance, 'academic_year', None)
        start = data.get('start_date') or getattr(self.instance, 'start_date', None)
        end = data.get('end_date') or getattr(self.instance, 'end_date', None)

        if end and start and end < start:
            raise serializers.ValidationError('The end date cannot be before the start date.')

        # The bed conflict is checked in validate_bed so the message can name the
        # current occupant; a student cannot hold two beds in one session either
        # way, so it is caught here.
        if student is not None and year is not None:
            dup = HostelAllocation.objects.filter(
                student=student, academic_year=year, is_active=True)
            if self.instance:
                dup = dup.exclude(pk=self.instance.pk)
            if dup.exists():
                raise serializers.ValidationError(
                    'This student already has a bed in the selected session.')

        return data


class HostelFoodMenuSerializer(serializers.ModelSerializer):
    class Meta:
        model = HostelFoodMenu
        fields = '__all__'


class HostelAttendanceSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.full_name', read_only=True)

    class Meta:
        model = HostelAttendance
        fields = '__all__'
