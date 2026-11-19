from rest_framework import serializers
from .models import Certificate, CertificateTemplate


class CertificateTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = CertificateTemplate
        fields = '__all__'


class CertificateSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.full_name', read_only=True)
    certificate_type_display = serializers.CharField(source='get_certificate_type_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = Certificate
        fields = [
            'id', 'certificate_no', 'student', 'student_name',
            'certificate_type', 'certificate_type_display', 'template',
            'issue_date', 'issue_date_bs', 'academic_year', 'status',
            'status_display', 'remarks', 'issued_by', 'generated_pdf',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['certificate_no', 'issued_by', 'created_at', 'updated_at']
