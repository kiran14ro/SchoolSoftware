from django.contrib import admin
from .models import ExamType, Exam, Subject, MarksEntry, Grade, ProgressCard


@admin.register(ExamType)
class ExamTypeAdmin(admin.ModelAdmin):
    list_display = ['name', 'code']
    search_fields = ['name', 'code']


@admin.register(Exam)
class ExamAdmin(admin.ModelAdmin):
    list_display = ['name', 'exam_type', 'academic_year', 'start_date', 'end_date', 'is_published']
    list_filter = ['exam_type', 'academic_year', 'is_published']
    search_fields = ['name']


@admin.register(Subject)
class SubjectAdmin(admin.ModelAdmin):
    list_display = ['name', 'code', 'full_marks', 'pass_marks', 'is_optional']
    list_filter = ['is_optional']
    search_fields = ['name', 'code']

    def class_rooms_display(self, obj):
        return ', '.join(obj.class_rooms.values_list('name', flat=True))
    class_rooms_display.short_description = 'Class Rooms'


@admin.register(MarksEntry)
class MarksEntryAdmin(admin.ModelAdmin):
    list_display = ['student', 'exam', 'subject', 'theory_marks', 'practical_marks', 'total_marks', 'grade']
    list_filter = ['exam', 'subject']
    search_fields = ['student__first_name', 'student__last_name', 'student__admission_no']


@admin.register(Grade)
class GradeAdmin(admin.ModelAdmin):
    list_display = ['name', 'min_percentage', 'max_percentage', 'grade_point', 'description']


@admin.register(ProgressCard)
class ProgressCardAdmin(admin.ModelAdmin):
    list_display = ['student', 'exam', 'total_marks_obtained', 'total_full_marks', 'percentage', 'grade', 'rank']
    list_filter = ['exam']
    search_fields = ['student__first_name', 'student__last_name', 'student__admission_no']
