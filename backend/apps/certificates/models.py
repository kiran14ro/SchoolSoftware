from django.db import models
from django.conf import settings

CERTIFICATE_TYPES = [
    ('TC', 'Transfer Certificate'),
    ('CC', 'Character Certificate'),
    ('BC', 'Birth Certificate'),
    ('MC', 'Migration Certificate'),
    ('SC', 'School Leaving Certificate'),
    ('PROV', 'Provisional Certificate'),
    ('BON', 'Bonafide Certificate'),
    ('EXP', 'Experience Certificate'),
    ('COND', 'Conduct Certificate'),
    ('OTHER', 'Other'),
]

STATUS_CHOICES = [
    ('draft', 'Draft'),
    ('printed', 'Printed'),
    ('issued', 'Issued'),
    ('cancelled', 'Cancelled'),
]


class CertificateTemplate(models.Model):
    name = models.CharField(max_length=100)
    certificate_type = models.CharField(max_length=20, choices=CERTIFICATE_TYPES)
    content = models.TextField(help_text='HTML with {{placeholders}}')
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'certificate_templates'
        ordering = ['name']

    def __str__(self):
        return f"{self.name} ({self.get_certificate_type_display()})"


class Certificate(models.Model):
    certificate_no = models.CharField(max_length=30, unique=True)
    student = models.ForeignKey('students.Student', on_delete=models.CASCADE, related_name='certificates')
    certificate_type = models.CharField(max_length=20, choices=CERTIFICATE_TYPES)
    template = models.ForeignKey(CertificateTemplate, on_delete=models.SET_NULL, null=True, blank=True)
    issue_date = models.DateField()
    issue_date_bs = models.CharField(max_length=20, blank=True)
    academic_year = models.ForeignKey('students.AcademicYear', on_delete=models.SET_NULL, null=True, blank=True)
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='draft')
    remarks = models.TextField(blank=True)
    issued_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='issued_certificates')
    generated_pdf = models.FileField(upload_to='certificates/', null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'certificates'
        ordering = ['-issue_date']

    def __str__(self):
        return f"{self.certificate_no} - {self.student} ({self.get_certificate_type_display()})"

    def save(self, *args, **kwargs):
        if not self.certificate_no:
            last = Certificate.objects.order_by('-id').first()
            num = (last.id + 1) if last else 1
            prefix = self.certificate_type
            self.certificate_no = f"{prefix}-{num:06d}"
        super().save(*args, **kwargs)
