from django.contrib import admin

from .models import Homework, HomeworkSubmission


class SubmissionInline(admin.TabularInline):
    model = HomeworkSubmission
    extra = 0
    readonly_fields = ['student', 'submitted_at', 'is_reviewed']


@admin.register(Homework)
class HomeworkAdmin(admin.ModelAdmin):
    list_display = ['title', 'class_room', 'section', 'due_date', 'is_active', 'created_by', 'created_at']
    list_filter = ['class_room', 'is_active', 'created_at']
    search_fields = ['title', 'description', 'subject']
    readonly_fields = ['created_at', 'updated_at']
    inlines = [SubmissionInline]


@admin.register(HomeworkSubmission)
class HomeworkSubmissionAdmin(admin.ModelAdmin):
    list_display = ['homework', 'student', 'submitted_at', 'is_reviewed', 'reviewed_at']
    list_filter = ['is_reviewed', 'submitted_at']
    search_fields = ['homework__title', 'student__first_name', 'student__last_name']
    readonly_fields = ['submitted_at', 'reviewed_at']
