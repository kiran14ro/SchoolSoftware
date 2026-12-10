from rest_framework import serializers
from .models import (ExamType, Exam, Subject, MarksEntry, Grade, ProgressCard,
                     Remark, ExtraSubjectMark, ExamRoutine, ClassRoutine,
                     CASActivity, CASMark, LearningEvaluation, Division,
                     ExamPlacement)


class ExamTypeSerializer(serializers.ModelSerializer):
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True, default='')

    class Meta:
        model = ExamType
        fields = '__all__'


class ExamSerializer(serializers.ModelSerializer):
    exam_type_name = serializers.CharField(source='exam_type.name', read_only=True)
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True)
    class_room_name = serializers.CharField(source='class_room.name', read_only=True, default='')

    class Meta:
        model = Exam
        fields = '__all__'
        read_only_fields = ['id', 'created_at']


class ExamListSerializer(serializers.ModelSerializer):
    exam_type_name = serializers.CharField(source='exam_type.name', read_only=True)
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True)

    class Meta:
        model = Exam
        fields = ['id', 'name', 'exam_type', 'exam_type_name', 'academic_year',
                  'academic_year_name', 'class_room', 'start_date', 'end_date', 'is_published']


class SubjectSerializer(serializers.ModelSerializer):
    class_room_names = serializers.SerializerMethodField()
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True, default='')

    class Meta:
        model = Subject
        fields = '__all__'
        read_only_fields = ['id', 'created_at']

    def get_class_room_names(self, obj):
        return list(obj.class_rooms.values_list('name', flat=True))


class MarksEntrySerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.full_name', read_only=True)
    subject_name = serializers.CharField(source='subject.name', read_only=True)
    exam_name = serializers.CharField(source='exam.name', read_only=True)
    theory_pass = serializers.SerializerMethodField()
    practical_pass = serializers.SerializerMethodField()
    is_ng = serializers.SerializerMethodField()
    # Full/pass marks are needed by report cards so percentages are computed
    # against the subject's real maximum, not a hard-coded 100.
    subject_full_marks = serializers.SerializerMethodField()
    subject_practical_marks = serializers.SerializerMethodField()
    subject_pass_marks = serializers.SerializerMethodField()

    class Meta:
        model = MarksEntry
        fields = '__all__'
        read_only_fields = ['id', 'created_at', 'updated_at']

    def get_theory_pass(self, obj):
        if not obj.subject or obj.subject.full_marks == 0:
            return None
        return float(obj.theory_marks or 0) >= float(obj.subject.pass_marks or 0)

    def get_practical_pass(self, obj):
        if not obj.subject or obj.subject.practical_marks == 0:
            return None
        return float(obj.practical_marks or 0) >= float(obj.subject.practical_pass_marks or 0)

    def get_is_ng(self, obj):
        return obj.grade == 'NG'

    def get_subject_full_marks(self, obj):
        return float(obj.subject.full_marks or 0) if obj.subject else 0

    def get_subject_practical_marks(self, obj):
        return float(obj.subject.practical_marks or 0) if obj.subject else 0

    def get_subject_pass_marks(self, obj):
        return float(obj.subject.pass_marks or 0) if obj.subject else 0


class BulkMarksEntrySerializer(serializers.Serializer):
    exam = serializers.IntegerField()
    student = serializers.IntegerField()
    subject = serializers.IntegerField()
    theory_marks = serializers.DecimalField(max_digits=6, decimal_places=2, required=False, allow_null=True, default=None)
    practical_marks = serializers.DecimalField(max_digits=6, decimal_places=2, required=False, allow_null=True, default=None)
    remarks = serializers.CharField(max_length=200, required=False, allow_blank=True, default='')


class MarksEntryBulkSerializer(serializers.ListSerializer):
    child = MarksEntrySerializer()

    def create(self, validated_data):
        marks = [MarksEntry(**item) for item in validated_data]
        return MarksEntry.objects.bulk_create(marks)


class GradeSerializer(serializers.ModelSerializer):
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True, default='')

    class Meta:
        model = Grade
        fields = '__all__'


class ProgressCardSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.full_name', read_only=True)
    exam_name = serializers.CharField(source='exam.name', read_only=True)

    class Meta:
        model = ProgressCard
        fields = '__all__'
        read_only_fields = ['id', 'created_at']


class RemarkSerializer(serializers.ModelSerializer):
    # The form is percentage + remark text only: student/exam choosers are gone
    # (a blank student makes it a percentage-band remark) and grade/gpa are
    # derived from the percentage against the grade scale on save.
    student_name = serializers.SerializerMethodField()
    exam_name = serializers.SerializerMethodField()

    class Meta:
        model = Remark
        fields = '__all__'
        read_only_fields = [
            'id', 'student', 'exam', 'grade', 'gpa', 'created_at', 'updated_at',
        ]

    def get_student_name(self, obj) -> str:
        return obj.student.full_name if obj.student_id else ''

    def get_exam_name(self, obj) -> str:
        return obj.exam.name if obj.exam_id else ''


class ExtraSubjectMarkSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.full_name', read_only=True)
    roll_no = serializers.CharField(source='student.roll_no', read_only=True, default='')
    exam_name = serializers.CharField(source='exam.name', read_only=True)
    teacher_name = serializers.CharField(source='teacher.get_full_name', read_only=True, default='')

    class Meta:
        model = ExtraSubjectMark
        fields = '__all__'
        read_only_fields = ['id', 'created_at', 'updated_at']


class ExamRoutineSerializer(serializers.ModelSerializer):
    subject_name = serializers.CharField(source='subject.name', read_only=True)
    class_room_name = serializers.CharField(source='class_room.name', read_only=True)
    invigilator_name = serializers.CharField(source='invigilator.get_full_name', read_only=True, default='')

    class Meta:
        model = ExamRoutine
        fields = '__all__'
        read_only_fields = ['id', 'created_at']


class ClassRoutineSerializer(serializers.ModelSerializer):
    subject_name = serializers.CharField(source='subject.name', read_only=True)
    class_room_name = serializers.CharField(source='class_room.name', read_only=True)
    teacher_name = serializers.CharField(source='teacher.get_full_name', read_only=True, default='')
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True, default='')

    class Meta:
        model = ClassRoutine
        fields = '__all__'
        read_only_fields = ['id', 'created_at']


class CASActivitySerializer(serializers.ModelSerializer):
    subject_name = serializers.CharField(source='subject.name', read_only=True)

    class Meta:
        model = CASActivity
        fields = '__all__'
        read_only_fields = ['id', 'created_at']


class CASMarkSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.full_name', read_only=True)
    activity_title = serializers.CharField(source='activity.title', read_only=True)

    class Meta:
        model = CASMark
        fields = '__all__'
        read_only_fields = ['id', 'created_at', 'updated_at']


class LearningEvaluationSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.full_name', read_only=True)
    subject_name = serializers.CharField(source='subject.name', read_only=True)

    class Meta:
        model = LearningEvaluation
        fields = '__all__'
        read_only_fields = ['id', 'created_at', 'updated_at']


class DivisionSerializer(serializers.ModelSerializer):
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True, default='')

    class Meta:
        model = Division
        fields = '__all__'
        read_only_fields = ['id', 'created_at']


class ExamPlacementSerializer(serializers.ModelSerializer):
    """Placement row plus the profile values it can fall back to.

    The grid shows one line per student whether or not a placement exists
    yet, so the response carries the profile roll/symbol alongside the
    override columns and the values that would be written on the sheet.
    """
    student_name = serializers.CharField(source='student.full_name', read_only=True)
    admission_no = serializers.CharField(source='student.admission_no', read_only=True, default='')
    gender = serializers.CharField(source='student.gender', read_only=True, default='')
    profile_roll_no = serializers.CharField(source='student.roll_no', read_only=True, default='')
    profile_symbol_no = serializers.CharField(source='student.symbol_no', read_only=True, default='')
    roll_no_effective = serializers.SerializerMethodField()
    symbol_no_effective = serializers.SerializerMethodField()
    class_name = serializers.SerializerMethodField()
    section_name = serializers.SerializerMethodField()
    invigilator_name = serializers.SerializerMethodField()

    class Meta:
        model = ExamPlacement
        fields = '__all__'
        read_only_fields = ['id', 'created_at', 'updated_at']

    def get_roll_no_effective(self, obj):
        if not obj.student_id:
            return obj.roll_no
        return obj.roll_no or obj.student.roll_no or ''

    def get_symbol_no_effective(self, obj):
        if not obj.student_id:
            return obj.symbol_no
        return obj.symbol_no or obj.student.symbol_no or ''

    def get_class_name(self, obj):
        student = obj.student
        return student.current_class.name if student and student.current_class_id else ''

    def get_section_name(self, obj):
        student = obj.student
        return student.section.name if student and student.section_id else ''

    def get_invigilator_name(self, obj):
        if not obj.invigilator_id:
            return ''
        user = obj.invigilator
        return user.get_full_name() or user.username


class MarkDerivationMethodSerializer(serializers.ModelSerializer):
    class Meta:
        from .models import MarkDerivationMethod
        model = MarkDerivationMethod
        fields = ['id', 'name', 'formula', 'is_active', 'order']


class EvaluationComponentSerializer(serializers.ModelSerializer):
    class Meta:
        from .models import EvaluationComponent
        model = EvaluationComponent
        fields = ['id', 'name', 'weight', 'is_active', 'order']

    def validate_weight(self, value):
        if value < 0 or value > 100:
            raise serializers.ValidationError('Weight must be between 0 and 100.')
        return value


class ResultPublishSettingSerializer(serializers.ModelSerializer):
    class Meta:
        from .models import ResultPublishSetting
        model = ResultPublishSetting
        fields = ['id', 'hide_marks', 'show_grade', 'show_rank', 'show_gpa',
                  'show_remarks', 'allow_parent_view', 'allow_student_view']
        read_only_fields = ['id']


class CASTitleSerializer(serializers.ModelSerializer):
    class Meta:
        from .models import CASTitle
        model = CASTitle
        fields = ['id', 'name', 'icon', 'order']
