from django.contrib import admin
from .models import (AcademicYear, ClassRoom, Section, Student, StudentType,
                     StudentBatch, StudentGroup, StudentSubtype, StudentCaste,
                     StudentHobby, GuardianRelation, GuardianGroup,
                     Faculty, Level, Program, DocumentName,
                     Guardian, StudentDocument, StudentMedical,
                     StudentHistory, StudentPromotion, TeacherSubject,
                     Scholarship, AdmissionApplication)


@admin.register(AcademicYear)
class AcademicYearAdmin(admin.ModelAdmin):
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
