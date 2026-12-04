import datetime

from rest_framework import serializers
from .models import (
    Vehicle, Driver, Route, Stop, Trip, TransportAllocation, FuelLog,
    TransportFeeSetup, TransportSetting, FareSlab,
)

class VehicleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Vehicle
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at']


class DriverSerializer(serializers.ModelSerializer):
    class Meta:
        model = Driver
        fields = '__all__'
        read_only_fields = ['created_at']


class RouteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Route
        fields = '__all__'


class StopSerializer(serializers.ModelSerializer):
    # The fleet screen shows which route a pickup point belongs to. Without this
    # declared field the UI fell back to "#<id>" and route search never matched.
    route_name = serializers.CharField(source='route.name', read_only=True)

    class Meta:
        model = Stop
        fields = '__all__'
        read_only_fields = ['route_name']


class TripSerializer(serializers.ModelSerializer):
    # Same display names the allocation serializer already exposes: a trip row
    # is meaningless if route, bus and driver only show as foreign-key numbers.
    route_name = serializers.CharField(source='route.name', read_only=True)
    vehicle_no = serializers.CharField(source='vehicle.vehicle_no', read_only=True, default='')
    driver_name = serializers.CharField(source='driver.name', read_only=True, default='')

    class Meta:
        model = Trip
        fields = '__all__'
        read_only_fields = ['created_at', 'route_name', 'vehicle_no', 'driver_name']

    def to_internal_value(self, data):
        # Older rows were written with snake_case statuses. Accept both spellings
        # so editing one of them does not fail DRF's choice validation, and store
        # the canonical value the model declares.
        if hasattr(data, 'get') and 'status' in data:
            aliases = {
                'in_progress': 'InProgress', 'inprogress': 'InProgress',
                'in progress': 'InProgress', 'scheduled': 'Scheduled',
                'completed': 'Completed', 'cancelled': 'Cancelled',
            }
            incoming = str(data.get('status') or '')
            data = data.copy()
            data['status'] = aliases.get(incoming.lower(), incoming)
        return super().to_internal_value(data)


class FareSlabSerializer(serializers.ModelSerializer):
    route_name = serializers.CharField(source='route.name', read_only=True)
    band = serializers.SerializerMethodField()

    class Meta:
        model = FareSlab
        fields = ['id', 'route', 'academic_year', 'from_km', 'to_km', 'amount',
                  'frequency', 'route_name', 'band']
        read_only_fields = ['route_name', 'band']

    def get_band(self, obj):
        """Readable label - '0 to 3 km' or '3 km and above'."""
        top = f'{obj.to_km:g} km' if obj.to_km is not None else 'and above'
        return f'{obj.from_km:g} to {top}'

    def validate(self, data):
        lo = data.get('from_km')
        hi = data.get('to_km')
        if lo is not None and hi is not None and hi <= lo:
            raise serializers.ValidationError(
                'The upper limit must be greater than the lower limit.')
        # A second band starting inside this one would make the fare ambiguous:
        # a stop at 4 km would match both 0-5 and 3-6.
        qs = FareSlab.objects.filter(route=data.get('route') or self.instance.route,
                                     academic_year=data.get('academic_year') or self.instance.academic_year)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        for other in qs:
            if hi is not None and lo is not None and lo < (other.to_km if other.to_km is not None else hi) \
                    and other.from_km < hi:
                raise serializers.ValidationError(
                    f'This band overlaps "{other}". Distance bands must not overlap, '
                    f'otherwise a stop could match two different fares.')
        return data


class TransportSettingSerializer(serializers.ModelSerializer):
    class Meta:
        model = TransportSetting
        fields = ['id', 'mid_month_policy', 'fare_mode', 'fixed_student_rate',
                  'allow_multiple_routes', 'allow_bus_for_hostelers', 'updated_at']
        read_only_fields = ['id', 'updated_at']


class TransportAllocationSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.full_name', read_only=True)
    admission_no = serializers.CharField(source='student.admission_no', read_only=True)
    student_class = serializers.CharField(source='student.current_class.name', read_only=True, default='')
    route_name = serializers.CharField(source='route.name', read_only=True)
    stop_name = serializers.CharField(source='stop.name', read_only=True, default='')
    vehicle_no = serializers.CharField(source='vehicle.vehicle_no', read_only=True, default='')

    class Meta:
        model = TransportAllocation
        fields = '__all__'
        read_only_fields = ['created_at']

    def validate(self, data):
        student = data.get('student') or getattr(self.instance, 'student', None)
        if student is None:
            return data

        settings = TransportSetting.load()

        # A resident is already on site, so a bus seat for them is usually a
        # mistake. Where the school has said boarders do not ride, refuse it and
        # say why, rather than silently billing a family for a bus they cannot
        # take.
        if settings.allow_bus_for_hostelers is False:
            from apps.hostel.models import HostelAllocation
            year = data.get('academic_year') or getattr(self.instance, 'academic_year', None)
            resident = HostelAllocation.objects.filter(
                student=student, academic_year=year, is_active=True).exists()
            if resident:
                raise serializers.ValidationError(
                    'This student lives in the hostel, and this school does not give '
                    'boarders a bus seat. Release their bed first, or turn on "Allow a '
                    'student who lives in the hostel also hold a bus seat" in Transport '
                    'Settings.')

        if settings.allow_multiple_routes is False:
            year = data.get('academic_year') or getattr(self.instance, 'academic_year', None)
            start = data.get('effective_from') or getattr(self.instance, 'effective_from', None)
            end = data.get('effective_to') or getattr(self.instance, 'effective_to', None)
            others = TransportAllocation.objects.filter(
                student=student, academic_year=year, is_active=True)
            if self.instance:
                others = others.exclude(pk=self.instance.pk)
            # Overlapping periods only. A seat with no end date runs to the end
            # of time, so anything starting after it began is an overlap - the
            # earlier one would still be running. A seat that does end frees the
            # student once it does.
            for other in others:
                o_start, o_end = other.effective_from, other.effective_to
                other_start = o_start or datetime.date.min
                other_end = o_end or datetime.date.max
                my_start = start or datetime.date.min
                my_end = end or datetime.date.max
                if my_start <= other_end and my_end >= other_start:
                    raise serializers.ValidationError(
                        f'This student already has a seat on {other.route.name} for that '
                        f'period. End the earlier seat first, or allow more than one route '
                        f'in Transport Settings.')

        if data.get('effective_from') and data.get('effective_to'):
            if data['effective_to'] < data['effective_from']:
                raise serializers.ValidationError(
                    'The end date cannot be before the start date.')

        return data


class FuelLogSerializer(serializers.ModelSerializer):
    # Fuel rows are always read with the vehicle registration, not its id.
    vehicle_no = serializers.CharField(source='vehicle.vehicle_no', read_only=True)

    class Meta:
        model = FuelLog
        fields = '__all__'
        read_only_fields = ['created_at', 'vehicle_no']


class TransportFeeSetupSerializer(serializers.ModelSerializer):
    route_name = serializers.CharField(source='route.name', read_only=True, default='')
    stop_name = serializers.CharField(source='stop.name', read_only=True, default='')
    label = serializers.CharField(read_only=True)
    # A stop price must belong to the route named on the same row, otherwise the
    # pair would describe a stop that is not on that route.
    stop_route = serializers.PrimaryKeyRelatedField(source='stop.route', read_only=True, default=None)

    class Meta:
        model = TransportFeeSetup
        fields = ['id', 'academic_year', 'route', 'stop', 'stop_route', 'amount',
                  'frequency', 'is_active', 'remarks', 'route_name', 'stop_name',
                  'label', 'created_at', 'updated_at']
        read_only_fields = ['created_at', 'updated_at']

    def validate(self, data):
        route = data.get('route')
        stop = data.get('stop')
        if not route and not stop:
            raise serializers.ValidationError('Pick either a route or a stop.')
        if route and stop:
            raise serializers.ValidationError(
                'A fare applies to a route or to a stop, not both. '
                'Use a stop row to override one stop on a route that also has a route fare.')
        if stop and route and stop.route_id != route.id:
            raise serializers.ValidationError('That stop does not belong to the chosen route.')
        return data
