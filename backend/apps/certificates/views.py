from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import Certificate, CertificateTemplate
from .serializers import CertificateSerializer, CertificateTemplateSerializer


class CertificateTemplateViewSet(viewsets.ModelViewSet):
    queryset = CertificateTemplate.objects.all()
    serializer_class = CertificateTemplateSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['certificate_type', 'is_active']
    search_fields = ['name']


class CertificateViewSet(viewsets.ModelViewSet):
    queryset = Certificate.objects.select_related('student', 'issued_by').all()
    serializer_class = CertificateSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ['certificate_type', 'status', 'student', 'academic_year']
    search_fields = ['certificate_no', 'student__first_name', 'student__last_name']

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

    def perform_create(self, serializer):
        serializer.save(issued_by=self.request.user)

    @action(detail=True, methods=['post'])
    def issue(self, request, pk=None):
        from config.permissions import require_roles
        require_roles(request, 'ADMIN')
        certificate = self.get_object()
        if certificate.status == 'issued':
            return Response({'detail': 'Certificate already issued.'}, status=status.HTTP_400_BAD_REQUEST)
        certificate.status = 'issued'
        certificate.save()
        serializer = self.get_serializer(certificate)
        return Response(serializer.data)

    @action(detail=True, methods=['post'])
    def cancel(self, request, pk=None):
        from config.permissions import require_roles
        require_roles(request, 'ADMIN')
        certificate = self.get_object()
        if certificate.status == 'cancelled':
            return Response({'detail': 'Certificate already cancelled.'}, status=status.HTTP_400_BAD_REQUEST)
        certificate.status = 'cancelled'
        certificate.save()
        serializer = self.get_serializer(certificate)
        return Response(serializer.data)
