from django.db.models import Prefetch
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from apps.students.models import AcademicYear
from .models import (
    HostelBuilding, HostelRoom, HostelBed, HostelAllocation, HostelFoodMenu,
    HostelAttendance, HostelFeeSetup,
)
from .serializers import (
    HostelBuildingSerializer,
    HostelRoomSerializer,
    HostelBedSerializer,
    HostelAllocationSerializer,
    HostelFoodMenuSerializer,
    HostelAttendanceSerializer,
    HostelFeeSetupSerializer,
)


class HostelBuildingViewSet(viewsets.ModelViewSet):
    queryset = HostelBuilding.objects.all()
    serializer_class = HostelBuildingSerializer
    permission_classes = [IsAuthenticated]


class HostelRoomViewSet(viewsets.ModelViewSet):
    queryset = HostelRoom.objects.select_related('building').all()
    serializer_class = HostelRoomSerializer
    permission_classes = [IsAuthenticated]


class HostelBedViewSet(viewsets.ModelViewSet):
    queryset = HostelBed.objects.select_related('room').all()
    serializer_class = HostelBedSerializer
    permission_classes = [IsAuthenticated]


class HostelAllocationViewSet(viewsets.ModelViewSet):
    queryset = HostelAllocation.objects.select_related('student', 'bed', 'room', 'building', 'academic_year').all()
    serializer_class = HostelAllocationSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['student', 'academic_year', 'building']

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


class HostelFoodMenuViewSet(viewsets.ModelViewSet):
    queryset = HostelFoodMenu.objects.all()
    serializer_class = HostelFoodMenuSerializer
    permission_classes = [IsAuthenticated]


class HostelAttendanceViewSet(viewsets.ModelViewSet):
    queryset = HostelAttendance.objects.select_related('student').all()
    serializer_class = HostelAttendanceSerializer
    permission_classes = [IsAuthenticated]


class HostelFeeSetupViewSet(viewsets.ModelViewSet):
    """
    What a resident is charged, one row per component, for one session.

    Kept separate from the class fee structure on purpose: a hostel rate follows
    the building and room type, not the class, and the components need to stay
    distinguishable on a receipt.
    """
    queryset = HostelFeeSetup.objects.select_related(
        'academic_year', 'building', 'fee_head').all()
    serializer_class = HostelFeeSetupSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['academic_year', 'building', 'room_type', 'is_active']


class HostelDashboardViewSet(viewsets.ViewSet):
    """
    Bed occupancy for the setup screen.

    Counted from the beds and their active allocations rather than from the
    stored counters, so a room whose counter drifted after a student moved out
    still reports the truth.
    """
    permission_classes = [IsAuthenticated]

    def list(self, request):
        year_id = request.query_params.get('academic_year')
        if not year_id:
            # The Android/web occupancy screen has no session picker, so a
            # missing year means "the session running now" - answering 400
            # left that screen showing an error forever.
            current = AcademicYear.objects.filter(is_current=True).first()
            if current is None:
                return Response({'detail': 'academic_year is required.'}, status=400)
            year_id = current.pk
        try:
            year_id = int(year_id)
        except (TypeError, ValueError):
            return Response({'detail': 'Invalid academic_year'}, status=400)

        # Scoped to the requested session. Without this a bed freed last year still
        # read as taken, because the query below walked every allocation ever made
        # regardless of which one the caller asked about. The filter is applied once
        # in the prefetch so the per-bed read is served from cache instead of a
        # query per bed.
        allocs = HostelAllocation.objects.filter(
            is_active=True, academic_year_id=year_id).select_related('student')
        bed_qs = HostelBed.objects.prefetch_related(
            Prefetch('allocations', queryset=allocs))
        room_qs = HostelRoom.objects.filter(is_active=True).prefetch_related(
            Prefetch('beds', queryset=bed_qs))

        buildings = []
        for b in HostelBuilding.objects.filter(is_active=True).prefetch_related(
                Prefetch('rooms', queryset=room_qs)):
            rooms = []
            for r in b.rooms.all():
                beds = []
                free = 0
                for bed in r.beds.all():
                    alloc = bed.allocations.first()
                    if alloc is None:
                        free += 1
                    beds.append({
                        'id': bed.id,
                        'bed_no': bed.bed_no,
                        'student_id': alloc.student_id if alloc else None,
                        'student_name': alloc.student.full_name if alloc else None,
                        'admission_no': alloc.student.admission_no if alloc else None,
                        'start_date': alloc.start_date if alloc else None,
                        'end_date': alloc.end_date if alloc else None,
                    })
                rooms.append({
                    'id': r.id,
                    'room_no': r.room_no,
                    'floor': r.floor,
                    'room_type': r.room_type,
                    'beds': beds,
                    'capacity': len(beds),
                    'occupied': len(beds) - free,
                    'available': free,
                })
            buildings.append({
                'id': b.id, 'name': b.name, 'code': b.code, 'type': b.type,
                'rooms': rooms,
                'capacity': sum(x['capacity'] for x in rooms),
                'occupied': sum(x['occupied'] for x in rooms),
                'available': sum(x['available'] for x in rooms),
            })

        return Response({
            'buildings': buildings,
            'capacity': sum(x['capacity'] for x in buildings),
            'occupied': sum(x['occupied'] for x in buildings),
            'available': sum(x['available'] for x in buildings),
        })
