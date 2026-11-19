from django.contrib import admin
from .models import Certificate, CertificateTemplate


@admin.register(CertificateTemplate)
class CertificateTemplateAdmin(admin.ModelAdmin):
    list_display = ['name', 'certificate_type', 'is_active']
    list_filter = ['certificate_type', 'is_active']
    search_fields = ['name']


@admin.register(Certificate)
class CertificateAdmin(admin.ModelAdmin):
    list_display = ['certificate_no', 'student', 'certificate_type', 'issue_date', 'status']
    list_filter = ['certificate_type', 'status']
    search_fields = ['certificate_no', 'student__first_name', 'student__last_name']
