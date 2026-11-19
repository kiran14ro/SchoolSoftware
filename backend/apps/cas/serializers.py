from rest_framework import serializers
from .models import (CASTerm, CASRubricLevel, LearningIndicator, AssessmentFramework,
                     FrameworkItem, CASBatch, CASAssessment, RemedialAssessment)


class CASTermSerializer(serializers.ModelSerializer):
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True, default='')

    class Meta:
        model = CASTerm
        fields = '__all__'


class CASRubricLevelSerializer(serializers.ModelSerializer):
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True, default='')

    class Meta:
        model = CASRubricLevel
        fields = '__all__'


class LearningIndicatorSerializer(serializers.ModelSerializer):
    class_room_name = serializers.CharField(source='class_room.name', read_only=True, default='')
    subject_name = serializers.CharField(source='subject.name', read_only=True, default='')
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True, default='')

    class Meta:
        model = LearningIndicator
        fields = '__all__'


class FrameworkItemSerializer(serializers.ModelSerializer):
    indicator_code = serializers.CharField(source='indicator.indicator_code', read_only=True, default='')
    indicator_name = serializers.CharField(source='indicator.indicator_name', read_only=True, default='')
    effective_weight = serializers.SerializerMethodField()

    class Meta:
        model = FrameworkItem
        fields = '__all__'

    def get_effective_weight(self, obj):
        return obj.weight


class AssessmentFrameworkSerializer(serializers.ModelSerializer):
    class_room_name = serializers.CharField(source='class_room.name', read_only=True, default='')
    subject_name = serializers.CharField(source='subject.name', read_only=True, default='')
    term_name = serializers.CharField(source='term.name', read_only=True, default='')
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True, default='')
    items = FrameworkItemSerializer(many=True, read_only=True)

    class Meta:
        model = AssessmentFramework
        fields = '__all__'


class CASBatchSerializer(serializers.ModelSerializer):
    class_room_name = serializers.CharField(source='class_room.name', read_only=True, default='')
    section_name = serializers.CharField(source='section.name', read_only=True, default='')
    subject_name = serializers.CharField(source='subject.name', read_only=True, default='')
    term_name = serializers.CharField(source='term.name', read_only=True, default='')
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True, default='')
    assessments_count = serializers.IntegerField(source='assessments.count', read_only=True)

    class Meta:
        model = CASBatch
        fields = '__all__'
        read_only_fields = ['id', 'created_at', 'updated_at']


class CASAssessmentSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.full_name', read_only=True, default='')
    roll_no = serializers.CharField(source='student.roll_no', read_only=True, default='')
    admission_no = serializers.CharField(source='student.admission_no', read_only=True, default='')
    indicator_code = serializers.CharField(source='indicator.indicator_code', read_only=True, default='')
    indicator_name = serializers.CharField(source='indicator.indicator_name', read_only=True, default='')

    class Meta:
        model = CASAssessment
        fields = '__all__'
        read_only_fields = ['id', 'created_at', 'updated_at']

    def validate_score(self, value):
        if value is None or int(value) < 1 or int(value) > 4:
            raise serializers.ValidationError('Score must be between 1 and 4.')
        return value


class BulkScoreItemSerializer(serializers.Serializer):
    student = serializers.IntegerField()
    indicator = serializers.IntegerField()
    score = serializers.IntegerField(min_value=1, max_value=4)
    remarks = serializers.CharField(max_length=200, required=False, allow_blank=True, default='')


class RemedialAssessmentSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.full_name', read_only=True, default='')
    indicator_code = serializers.CharField(source='indicator.indicator_code', read_only=True, default='')
    indicator_name = serializers.CharField(source='indicator.indicator_name', read_only=True, default='')
    subject_name = serializers.CharField(source='subject.name', read_only=True, default='')
    term_name = serializers.CharField(source='term.name', read_only=True, default='')
    final_score = serializers.ReadOnlyField()

    class Meta:
        model = RemedialAssessment
        fields = '__all__'
        read_only_fields = ['id', 'created_at', 'updated_at']
