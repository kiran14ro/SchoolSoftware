from rest_framework import viewsets, mixins, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied
from .models import (
    SchoolProfile, FiscalYear, Holiday, WorkingDay,
    TimeSlot, Session, Routine, Branch, QuickAction
)
from .serializers import (
    SchoolProfileSerializer, FiscalYearSerializer, HolidaySerializer,
    WorkingDaySerializer, TimeSlotSerializer, SessionSerializer,
    RoutineSerializer, BranchSerializer, QuickActionSerializer
)


SIGNATURE_FIELDS = {
    'principal': ('principal_name', 'principal_signature'),
    'vice_principal': ('vice_principal_name', 'vice_principal_signature'),
    'accountant': ('accountant_name', 'accountant_signature'),
}


class SchoolProfileViewSet(mixins.RetrieveModelMixin,
                           mixins.UpdateModelMixin,
                           viewsets.GenericViewSet):
    queryset = SchoolProfile.objects.all()
    serializer_class = SchoolProfileSerializer
    permission_classes = [IsAuthenticated]

    def get_object(self):
        obj, _ = SchoolProfile.objects.get_or_create(pk=1)
        return obj

    @action(detail=False, methods=['patch'], url_path='signature')
    def update_signature(self, request):
        designation = (request.data.get('designation') or '').strip().lower()
        if designation not in SIGNATURE_FIELDS:
            return Response({'detail': 'Invalid designation.'}, status=status.HTTP_400_BAD_REQUEST)
        if request.user.role not in ('ADMIN', 'ACCOUNTANT'):
            raise PermissionDenied('Only admins and accountants can manage signatures.')
        if request.user.role == 'ACCOUNTANT' and designation != 'accountant':
            raise PermissionDenied('Accountants can only update the accountant signature.')

        obj = self.get_object()
        name_field, image_field = SIGNATURE_FIELDS[designation]
        name = request.data.get('name')
        image = request.FILES.get('signature_image')

        if name is None and image is None:
            return Response({'detail': 'Provide a name and/or signature_image.'}, status=status.HTTP_400_BAD_REQUEST)

        if name is not None:
            setattr(obj, name_field, (name or '').strip())
        if image is not None:
            serializer = self.get_serializer(obj, data={image_field: image}, partial=True)
            serializer.is_valid(raise_exception=True)
            setattr(obj, image_field, serializer.validated_data[image_field])
        obj.save()

        image_field_value = getattr(obj, image_field)
        return Response({
            'designation': designation,
            'name': getattr(obj, name_field),
            'signature_image': request.build_absolute_uri(image_field_value.url) if image_field_value else None,
        })


class FiscalYearViewSet(viewsets.ModelViewSet):
    queryset = FiscalYear.objects.all()
    serializer_class = FiscalYearSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['is_current']
    search_fields = ['name']


class HolidayViewSet(viewsets.ModelViewSet):
    queryset = Holiday.objects.all()
    serializer_class = HolidaySerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['is_optional']
    search_fields = ['name', 'description']


class WorkingDayViewSet(viewsets.ModelViewSet):
    queryset = WorkingDay.objects.all()
    serializer_class = WorkingDaySerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['is_working']
    search_fields = ['day_name']


class TimeSlotViewSet(viewsets.ModelViewSet):
    queryset = TimeSlot.objects.all()
    serializer_class = TimeSlotSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['is_break']
    search_fields = ['name']


class SessionViewSet(viewsets.ModelViewSet):
    queryset = Session.objects.all()
    serializer_class = SessionSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['is_active']
    search_fields = ['name']


class RoutineViewSet(viewsets.ModelViewSet):
    queryset = Routine.objects.select_related(
        'class_room', 'section', 'time_slot', 'teacher'
    ).all()
    serializer_class = RoutineSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['class_room', 'section', 'day', 'time_slot']
    search_fields = ['subject', 'room']


class BranchViewSet(viewsets.ModelViewSet):
    queryset = Branch.objects.all()
    serializer_class = BranchSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['is_main', 'is_active']
    search_fields = ['name', 'phone', 'email']


class QuickActionViewSet(viewsets.ModelViewSet):
    queryset = QuickAction.objects.all()
    serializer_class = QuickActionSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['is_active']
    search_fields = ['label', 'route']
