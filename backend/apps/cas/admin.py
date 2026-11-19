from django.contrib import admin
from .models import (CASTerm, CASRubricLevel, LearningIndicator, AssessmentFramework,
                     FrameworkItem, CASBatch, CASAssessment, RemedialAssessment)


@admin.register(CASTerm)
class CASTermAdmin(admin.ModelAdmin):
    list_display = ['name', 'academic_year', 'order', 'is_current', 'status']
    list_filter = ['academic_year', 'status', 'is_current']


@admin.register(CASRubricLevel)
class CASRubricLevelAdmin(admin.ModelAdmin):
    list_display = ['score', 'label', 'min_avg', 'max_avg', 'academic_year']
    list_filter = ['academic_year']


@admin.register(LearningIndicator)
class LearningIndicatorAdmin(admin.ModelAdmin):
    list_display = ['indicator_code', 'indicator_name', 'class_room', 'subject', 'category', 'weight', 'is_active']
    list_filter = ['class_room', 'subject', 'category', 'is_active']
    search_fields = ['indicator_code', 'indicator_name']


@admin.register(AssessmentFramework)
class AssessmentFrameworkAdmin(admin.ModelAdmin):
    list_display = ['name', 'class_room', 'subject', 'term', 'status']
    list_filter = ['academic_year', 'status']


@admin.register(CASBatch)
class CASBatchAdmin(admin.ModelAdmin):
    list_display = ['class_room', 'section', 'subject', 'term', 'assessment_type', 'assessment_date', 'status']
    list_filter = ['academic_year', 'term', 'status', 'assessment_type']


@admin.register(CASAssessment)
class CASAssessmentAdmin(admin.ModelAdmin):
    list_display = ['student', 'indicator', 'score', 'batch']
    list_filter = ['batch__term', 'batch__subject']


@admin.register(RemedialAssessment)
class RemedialAssessmentAdmin(admin.ModelAdmin):
    list_display = ['student', 'indicator', 'original_score', 'remedial_score', 'status']
    list_filter = ['status', 'term']
