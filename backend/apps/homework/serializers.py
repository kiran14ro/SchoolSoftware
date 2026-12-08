from rest_framework import serializers

from config.serializers import NullSafeRelatedFieldsMixin

from .models import Homework, HomeworkSubmission


class HomeworkSerializer(NullSafeRelatedFieldsMixin, serializers.ModelSerializer):
    class_room_name = serializers.CharField(source='class_room.name', read_only=True)
    section_name = serializers.CharField(source='section.name', read_only=True, default=None)
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True, default=None)
    created_by_name = serializers.SerializerMethodField()
    photo_url = serializers.SerializerMethodField()
    submission_count = serializers.IntegerField(read_only=True, default=0)
    # Filled in per requesting pupil: their own submission, if any.
    my_submission = serializers.SerializerMethodField()

    class Meta:
        model = Homework
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at', 'created_by']

    def get_created_by_name(self, obj):
        if not obj.created_by:
            return ''
        return obj.created_by.get_full_name() or obj.created_by.username

    def get_photo_url(self, obj):
        if not obj.photo:
            return None
        request = self.context.get('request')
        try:
            url = obj.photo.url
        except Exception:
            return None
        if request:
            return request.build_absolute_uri(url)
        return url

    def get_my_submission(self, obj):
        """The asking pupil's own submission (staff and pupils without one get null)."""
        student = self.context.get('my_student')
        if student is None:
            return None
        sub = next((s for s in obj.submissions.all() if s.student_id == student.id), None)
        if sub is None:
            return None
        return HomeworkSubmissionSerializer(sub, context=self.context).data


class HomeworkSubmissionSerializer(serializers.ModelSerializer):
    student_name = serializers.SerializerMethodField()
    student_roll = serializers.CharField(source='student.roll_no', read_only=True, default='')
    class_room_name = serializers.CharField(source='student.current_class.name', read_only=True, default='')
    photo_url = serializers.SerializerMethodField()

    class Meta:
        model = HomeworkSubmission
        fields = '__all__'
        read_only_fields = ['submitted_at', 'reviewed_at']

    def get_student_name(self, obj):
        s = obj.student
        return ' '.join(p for p in (s.first_name, s.middle_name, s.last_name) if p)

    def get_photo_url(self, obj):
        if not obj.photo:
            return None
        request = self.context.get('request')
        try:
            url = obj.photo.url
        except Exception:
            return None
        if request:
            return request.build_absolute_uri(url)
        return url
