from django.contrib import admin
from django import forms

from .models import (AcademicYear, ClassRoom, Section, Student, StudentType,
                     StudentBatch, StudentGroup, StudentSubtype, StudentCaste,
                     StudentHobby, GuardianRelation, GuardianGroup,
                     Faculty, Level, Program, DocumentName,
                     Guardian, StudentDocument, StudentMedical,
                     StudentHistory, StudentPromotion, TeacherSubject,
                     Scholarship, AdmissionApplication)


class AcademicYearAdminForm(forms.ModelForm):
    """Let the admin type dates the way the office writes them.

    The Django admin DateField only understands ``YYYY-MM-DD``; the office
    normally types ``2082/01/02`` or a Bikram Sambat date. This form accepts
    those shapes, converts a BS year (>= 2070) to AD, and fills the BS mirror
    fields automatically when only one side was entered.
    """

    INPUT_FORMATS = ['%Y-%m-%d', '%Y/%m/%d', '%Y.%m.%d',
                     '%d-%m-%Y', '%d/%m/%Y', '%d.%m.%Y']

    class Meta:
        model = AcademicYear
        fields = '__all__'

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for name in ('start_date', 'end_date'):
            field = self.fields.get(name)
            if field:
                field.input_formats = self.INPUT_FORMATS
                field.required = False

    @staticmethod
    def _parse(raw):
        if not raw:
            return None
        from datetime import date

        text = str(raw).strip().replace('/', '-').replace('.', '-')
        bits = text.split('-')
        if len(bits) != 3:
            return None
        try:
            nums = [int(b) for b in bits]
        except ValueError:
            return None
        if len(bits[0]) <= 2 and len(bits[2]) == 4:
            year, month, day = nums[2], nums[1], nums[0]
        else:
            year, month, day = nums
        if year >= 2070:  # Bikram Sambat input
            try:
                from nepali_date_converter import nepali_to_english_converter
                iso = nepali_to_english_converter(year, month, day)
                year, month, day = [int(x) for x in iso.split('-')]
            except Exception:
                return None
        try:
            return date(year, month, day)
        except ValueError:
            return None

    def _raw(self, name):
        return self.data.get(self.add_prefix(name)) or self.data.get(name)

    def clean(self):
        cleaned = super().clean()
        from nepali_datetime import date as nd

        for ad_name, bs_name in (('start_date', 'start_date_bs'),
                                 ('end_date', 'end_date_bs')):
            value = self._parse(self._raw(ad_name)) or cleaned.get(ad_name)
            if not value:
                value = self._parse(self._raw(bs_name))
            if value:
                cleaned[ad_name] = value
                if not cleaned.get(bs_name):
                    try:
                        cleaned[bs_name] = str(nd.from_datetime_date(value))
                    except Exception:
                        pass
            else:
                self.add_error(ad_name, 'Enter a date (AD or BS), e.g. 2082-01-02.')
        return cleaned


@admin.register(AcademicYear)
class AcademicYearAdmin(admin.ModelAdmin):
    form = AcademicYearAdminForm
    list_display = ['name', 'start_date', 'end_date', 'is_current']
    list_filter = ['is_current']
    search_fields = ['name']


@admin.register(ClassRoom)
class ClassRoomAdmin(admin.ModelAdmin):
    list_display = ['name', 'order']
    ordering = ['order']
    search_fields = ['name']


@admin.register(Section)
class SectionAdmin(admin.ModelAdmin):
    list_display = ['name']
    filter_horizontal = ['class_rooms']


@admin.register(Student)
class StudentAdmin(admin.ModelAdmin):
    list_display = ['admission_no', 'full_name', 'current_class', 'section', 'is_active']
    list_filter = ['current_class', 'section', 'is_active', 'gender', 'student_type']
    search_fields = ['admission_no', 'first_name', 'last_name', 'father_name']


@admin.register(StudentType)
class StudentTypeAdmin(admin.ModelAdmin):
    list_display = ['name']


@admin.register(StudentBatch)
class StudentBatchAdmin(admin.ModelAdmin):
    list_display = ['name']


@admin.register(StudentGroup)
class StudentGroupAdmin(admin.ModelAdmin):
    list_display = ['name']


@admin.register(StudentSubtype)
class StudentSubtypeAdmin(admin.ModelAdmin):
    list_display = ['name']


@admin.register(StudentCaste)
class StudentCasteAdmin(admin.ModelAdmin):
    list_display = ['name']


@admin.register(StudentHobby)
class StudentHobbyAdmin(admin.ModelAdmin):
    list_display = ['name']


@admin.register(GuardianRelation)
class GuardianRelationAdmin(admin.ModelAdmin):
    list_display = ['name']


@admin.register(GuardianGroup)
class GuardianGroupAdmin(admin.ModelAdmin):
    list_display = ['name']


@admin.register(Faculty)
class FacultyAdmin(admin.ModelAdmin):
    list_display = ['name']


@admin.register(Level)
class LevelAdmin(admin.ModelAdmin):
    list_display = ['name']


@admin.register(Program)
class ProgramAdmin(admin.ModelAdmin):
    list_display = ['name']


@admin.register(DocumentName)
class DocumentNameAdmin(admin.ModelAdmin):
    list_display = ['name']


@admin.register(Guardian)
class GuardianAdmin(admin.ModelAdmin):
    list_display = ['name', 'relation', 'student', 'phone', 'is_primary']
    list_filter = ['relation', 'is_primary']
    search_fields = ['name', 'phone', 'student__first_name']


@admin.register(StudentDocument)
class StudentDocumentAdmin(admin.ModelAdmin):
    list_display = ['student', 'title', 'document_type', 'verified', 'uploaded_at']
    list_filter = ['document_type', 'verified']


@admin.register(StudentMedical)
class StudentMedicalAdmin(admin.ModelAdmin):
    list_display = ['student', 'blood_group', 'height', 'weight']


@admin.register(StudentHistory)
class StudentHistoryAdmin(admin.ModelAdmin):
    list_display = ['student', 'event_type', 'description', 'reference_date']
    list_filter = ['event_type']


@admin.register(StudentPromotion)
class StudentPromotionAdmin(admin.ModelAdmin):
    list_display = ['student', 'from_class', 'to_class', 'result', 'promoted_date']
    list_filter = ['result']


@admin.register(TeacherSubject)
class TeacherSubjectAdmin(admin.ModelAdmin):
    list_display = ['teacher', 'subject', 'academic_year']


@admin.register(Scholarship)
class ScholarshipAdmin(admin.ModelAdmin):
    list_display = ['student', 'scholarship_type', 'amount', 'percentage', 'academic_year', 'is_active']
    list_filter = ['scholarship_type', 'is_active', 'academic_year']
    search_fields = ['student__first_name', 'student__admission_no', 'remarks']


@admin.register(AdmissionApplication)
class AdmissionApplicationAdmin(admin.ModelAdmin):
    list_display = ['application_no', 'first_name', 'last_name', 'applying_for_class', 'status', 'applied_date']
    list_filter = ['status', 'applying_for_class', 'gender']
    search_fields = ['application_no', 'first_name', 'last_name', 'phone']
