from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from config.scoping import AcademicYearDateRangeMixin
from .models import (
    Vehicle, Driver, Route, Stop, Trip, TransportAllocation, FuelLog,
    TransportFeeSetup, TransportSetting, FareSlab,
)
from .serializers import (
    VehicleSerializer,
    DriverSerializer,
    RouteSerializer,
    StopSerializer,
    TripSerializer,
    TransportAllocationSerializer,
    FuelLogSerializer,
    TransportFeeSetupSerializer,
    FareSlabSerializer,
)


class VehicleViewSet(viewsets.ModelViewSet):
    queryset = Vehicle.objects.all()
    serializer_class = VehicleSerializer
    permission_classes = [IsAuthenticated]


class DriverViewSet(viewsets.ModelViewSet):
    queryset = Driver.objects.all()
    serializer_class = DriverSerializer
    permission_classes = [IsAuthenticated]


class RouteViewSet(viewsets.ModelViewSet):
    queryset = Route.objects.all()
    serializer_class = RouteSerializer
    permission_classes = [IsAuthenticated]


class StopViewSet(viewsets.ModelViewSet):
    queryset = Stop.objects.select_related('route').all()
    serializer_class = StopSerializer
    permission_classes = [IsAuthenticated]


class TripViewSet(AcademicYearDateRangeMixin, viewsets.ModelViewSet):
    session_date_field = 'trip_date'
    queryset = Trip.objects.select_related('route', 'vehicle', 'driver').all()
    serializer_class = TripSerializer
    permission_classes = [IsAuthenticated]


class TransportAllocationViewSet(viewsets.ModelViewSet):
    queryset = TransportAllocation.objects.select_related('student', 'route', 'stop', 'vehicle', 'academic_year').all()
    serializer_class = TransportAllocationSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['student', 'academic_year', 'route', 'vehicle']

    def get_queryset(self):
        qs = super().get_queryset()
        academic_year = self.request.query_params.get('academic_year')
        if academic_year:
            qs = qs.filter(academic_year_id=academic_year)
        elif self.request.academic_year:
            qs = qs.filter(academic_year=self.request.academic_year)
        else:
            qs = qs.none()
        return qs


class FuelLogViewSet(AcademicYearDateRangeMixin, viewsets.ModelViewSet):
    session_date_field = 'date'
    queryset = FuelLog.objects.select_related('vehicle').all()
    serializer_class = FuelLogSerializer
    permission_classes = [IsAuthenticated]


class TransportFeeSetupViewSet(viewsets.ModelViewSet):
    """
    Fares for one session, plus the whole grid in a single save.

    The setup screen edits every route and stop at once, so a per-row PUT would
    mean a request per cell. `bulk_save` takes the full grid, writes only the
    cells whose amount actually moved, and removes the ones cleared to zero.
    """
    queryset = TransportFeeSetup.objects.select_related(
        'route', 'stop', 'stop__route', 'academic_year').all()
    serializer_class = TransportFeeSetupSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['academic_year', 'route', 'stop', 'frequency', 'is_active']

    @action(detail=False, methods=['post'])
    def bulk_save(self, request):
        """
        Body: { academic_year, rows: [{ id?, route?, stop?, amount, frequency? }] }

        `id` present  -> update that row.
        `id` absent with an amount  -> create.
        `id` absent with amount 0   -> nothing to bill, so no row is made.
        """
        year_id = request.data.get('academic_year')
        if not year_id:
            return Response({'detail': 'academic_year is required.'}, status=400)

        try:
            year = request.data.get('_year_object')
        except Exception:
            year = None
        from apps.students.models import AcademicYear
        try:
            year = AcademicYear.objects.get(id=year_id)
        except AcademicYear.DoesNotExist:
            return Response({'detail': 'Unknown academic year.'}, status=400)

        rows = request.data.get('rows')
        if not isinstance(rows, list):
            return Response({'detail': 'rows must be a list.'}, status=400)

        existing = {
            s.id: s for s in TransportFeeSetup.objects.filter(academic_year=year)
        }
        created = updated = deleted = 0
        errors = []

        # The whole-grid view of the rules, so a stop fare can be checked against
        # the route fare it belongs to. Frontend stops this first, but the API
        # has to hold the rule on its own - a stop sits on the route, so charging
        # more for the stop than for the whole route cannot be intended.
        route_amounts = {}
        for s in existing.values():
            if s.route_id:
                route_amounts[s.route_id] = float(s.amount)

        def check_violation(stop, amount):
            """True means the row must be skipped - callers rely on that."""
            if stop is None or amount <= 0:
                return False
            route_fare = route_amounts.get(stop.route_id)
            if route_fare is not None and amount > route_fare:
                errors.append(
                    f'Stop "{stop.name}" at Rs. {amount:g} is above its whole-route '
                    f'fare of Rs. {route_fare:g}.')
                return True
            return False

        for row in rows:
            row_id = row.get('id')
            amount = row.get('amount')
            try:
                amount = float(amount)
            except (TypeError, ValueError):
                amount = 0.0
            if amount < 0:
                amount = 0.0
            frequency = row.get('frequency') or 'monthly'
            remarks = (row.get('remarks') or '')[:200]

            if row_id:
                setup = existing.get(int(row_id))
                if setup is None:
                    errors.append(f'Row {row_id} is not part of this session.')
                    continue
                if amount <= 0:
                    # Clearing a fare means it is not charged, so the rule goes
                    # rather than lingering as a zero that billing must skip.
                    setup.delete()
                    deleted += 1
                    continue
                if setup.route_id:
                    route_amounts[setup.route_id] = amount
                elif setup.stop_id:
                    if check_violation(setup.stop, amount):
                        continue
                if float(setup.amount) != amount or setup.frequency != frequency:
                    setup.amount = amount
                    setup.frequency = frequency
                    setup.remarks = remarks
                    setup.save(update_fields=['amount', 'frequency', 'remarks', 'updated_at'])
                    updated += 1
            elif amount > 0:
                stop_id = row.get('stop')
                route_id = row.get('route')
                if not stop_id and not route_id:
                    errors.append('A fare needs a route or a stop.')
                    continue
                target = {}
                if stop_id:
                    try:
                        stop = Stop.objects.select_related('route').get(id=stop_id)
                    except Stop.DoesNotExist:
                        errors.append(f'Stop {stop_id} no longer exists.')
                        continue
                    if check_violation(stop, amount):
                        continue
                    target = {'stop': stop, 'route': None}
                else:
                    try:
                        route = Route.objects.get(id=route_id)
                    except Route.DoesNotExist:
                        errors.append(f'Route {route_id} no longer exists.')
                        continue
                    target = {'stop': None, 'route': route}

                # Editing the same target twice in one save would collide on the
                # unique constraint, so the last value for a target wins.
                TransportFeeSetup.objects.filter(academic_year=year, **target).delete()
                TransportFeeSetup.objects.create(
                    academic_year=year, amount=amount, frequency=frequency,
                    remarks=remarks, **target)
                if target['route'] is not None:
                    route_amounts[target['route'].id] = amount
                created += 1

        return Response({
            'created': created, 'updated': updated, 'deleted': deleted,
            'errors': errors,
        })

    @action(detail=False, methods=['get'])
    def grid(self, request):
        """
        Every route with its stops and the fare set on each, for one session.

        Returned as one shape so the setup screen renders in a single pass:
        routes carry their stops, and each stop carries the setup id (or null)
        so an unchanged cell is not rewritten on save.
        """
        year_id = request.query_params.get('academic_year')
        if not year_id:
            return Response({'detail': 'academic_year is required.'}, status=400)

        setups = TransportFeeSetup.objects.filter(
            academic_year_id=year_id, is_active=True).select_related('route', 'stop')

        by_route = {}
        by_stop = {}
        for s in setups:
            if s.stop_id:
                by_stop[s.stop_id] = {
                    'id': s.id, 'amount': float(s.amount), 'frequency': s.frequency,
                }
            elif s.route_id:
                by_route[s.route_id] = {
                    'id': s.id, 'amount': float(s.amount), 'frequency': s.frequency,
                }

        routes = []
        for r in Route.objects.filter(is_active=True).prefetch_related('stops'):
            rset = by_route.get(r.id)
            routes.append({
                'id': r.id, 'name': r.name,
                'start_point': r.start_point, 'end_point': r.end_point,
                'distance_km': float(r.distance_km or 0),
                # The route's price-list fare, shown as the starting value so the
                # accountant can lift a whole route into the session in one go.
                'fare_amount': float(r.fare_amount or 0),
                'setup': rset,
                'stops': [{
                    'id': st.id, 'name': st.name, 'order': st.order,
                    'arrival_time': st.arrival_time.strftime('%H:%M') if st.arrival_time else '',
                    'fare_from_start': float(st.fare_from_start or 0),
                    'setup': by_stop.get(st.id),
                } for st in r.stops.all()],
            })

        return Response({'routes': routes})

    @action(detail=False, methods=['get', 'post'])
    def fare_preview(self, request):
        """
        What this student's bus would cost, and how.

        A read on GET, a calculation on POST: the allocation form calls it while
        staff are still choosing a route and stop, so the fare shown is the one
        that will be billed. Computing it through the same resolver the fee
        engine uses means the screen and the invoice can never disagree.

        GET  ?student=&academic_year=            -> the current seat
        POST {student, academic_year, route?, stop?} -> a hypothetical seat
        """
        from apps.students.models import AcademicYear
        from apps.fees.accommodation import (
            active_transport_allocation, resolve_transport_fare,
            transport_charge_schedule, bs_parts,
        )

        if request.method == 'POST':
            student_id = request.data.get('student')
            year_id = request.data.get('academic_year')
            route_id = request.data.get('route')
            stop_id = request.data.get('stop')
        else:
            student_id = request.query_params.get('student')
            year_id = request.query_params.get('academic_year')
            route_id = request.query_params.get('route')
            stop_id = request.query_params.get('stop')

        if not student_id or not year_id:
            return Response({'detail': 'student and academic_year are required.'}, status=400)

        try:
            year = AcademicYear.objects.get(id=year_id)
        except AcademicYear.DoesNotExist:
            return Response({'detail': 'Unknown academic year.'}, status=400)

        from apps.students.models import Student
        try:
            student = Student.objects.get(id=student_id)
        except Student.DoesNotExist:
            return Response({'detail': 'Unknown student.'}, status=400)

        # A POST is a hypothetical - the seat has not been saved yet - so the
        # saved one is only read when the screen asks for the current state.
        if request.method == 'POST' and (route_id or stop_id):
            allocation = _unsaved_allocation(student, year, route_id, stop_id)
        else:
            allocation = active_transport_allocation(student, year)

        if allocation is None:
            return Response({
                'has_allocation': False, 'fare': None, 'schedule': [],
                'message': 'No active seat for this student in the selected session.',
            })

        fare = resolve_transport_fare(allocation, year)
        schedule = []
        if year.start_date:
            bs_year = bs_parts(year.start_date)[0]
            for m in range(1, 13):
                from apps.fees.accommodation import transport_charge_for_month, BS_MONTHS
                charge = transport_charge_for_month(allocation, year, bs_year, m)
                if charge:
                    schedule.append({
                        'month': BS_MONTHS[m - 1],
                        'amount': float(charge['amount']),
                        'prorated': bool(charge.get('prorated')),
                        'days_used': charge.get('days_used'),
                        'days_in_month': charge.get('days_in_month'),
                    })

        return Response({
            'has_allocation': True,
            'route_name': allocation.route.name,
            'stop_name': allocation.stop.name if allocation.stop_id else None,
            'vehicle_no': allocation.vehicle.vehicle_no if allocation.vehicle_id else None,
            'seat_no': allocation.seat_no or None,
            'effective_from': allocation.effective_from,
            'effective_to': allocation.effective_to,
            'fare': (
                {'amount': float(fare['amount']), 'frequency': fare['frequency'],
                 'source': fare['source']} if fare else None
            ),
            'schedule': schedule,
            'year_total': round(sum(x['amount'] for x in schedule), 2),
        })


def _unsaved_allocation(student, year, route_id, stop_id):
    """
    A stand-in for a seat that is being chosen but not yet saved.

    Built in memory rather than written, so a half-finished form leaves nothing
    behind. The fare resolver only reads attributes off the object, so this is
    enough to get a real figure without touching the database.
    """
    from apps.transport.models import Route, Stop

    from apps.fees.accommodation import active_transport_allocation

    allocation = active_transport_allocation(student, year)
    if allocation is None:
        allocation = TransportAllocation(
            student=student, academic_year=year, is_active=True)

    if route_id:
        try:
            allocation.route = Route.objects.get(id=route_id)
        except (Route.DoesNotExist, ValueError, TypeError):
            from rest_framework.exceptions import ValidationError
            raise ValidationError({'route': 'Unknown route.'})
    if stop_id:
        try:
            allocation.stop = Stop.objects.get(id=stop_id)
        except (Stop.DoesNotExist, ValueError, TypeError):
            allocation.stop = None
    elif stop_id is not None or not route_id:
        # Explicitly no stop chosen means the whole-route fare, so clear any
        # stop carried over from the previous seat.
        allocation.stop = None

    return allocation


class TransportSettingViewSet(viewsets.ViewSet):
    """
    School-wide transport policy.

    Read with no id, written with pk=1 - there is exactly one settings row, so
    the singleton is implied by the route rather than by a lookup.
    """
    permission_classes = [IsAuthenticated]

    class _Serializer(serializers.ModelSerializer):
        class Meta:
            model = TransportSetting
            fields = ['mid_month_policy', 'fare_mode', 'fixed_student_rate',
                      'allow_multiple_routes', 'allow_bus_for_hostelers', 'updated_at']
            read_only_fields = ['updated_at']

    def list(self, request):
        return Response(self._Serializer(TransportSetting.load()).data)

    def create(self, request):
        settings = TransportSetting.load()
        for field in ('mid_month_policy', 'fare_mode', 'allow_multiple_routes',
                      'allow_bus_for_hostelers'):
            if field in request.data:
                setattr(settings, field, request.data[field])
        if 'fixed_student_rate' in request.data:
            try:
                settings.fixed_student_rate = max(float(request.data['fixed_student_rate'] or 0), 0)
            except (TypeError, ValueError):
                return Response({'detail': 'fixed_student_rate must be a number.'}, status=400)
        settings.save()
        return Response(self._Serializer(settings).data)


class FareSlabViewSet(viewsets.ModelViewSet):
    """Distance bands for schools that price by how far a student travels."""
    queryset = FareSlab.objects.select_related('route', 'academic_year').all()
    serializer_class = FareSlabSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['route', 'academic_year']
