from rest_framework import serializers
from .models import Attendance, LeaveRequest, HolidayAssignment, AttendanceSummary


class AttendanceSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.full_name', read_only=True, default='')
    teacher_name = serializers.CharField(source='teacher.full_name', read_only=True, default='')
    marked_by_name = serializers.CharField(source='marked_by.full_name', read_only=True, default='')

    class Meta:
        model = Attendance
        fields = '__all__'
        read_only_fields = ['id', 'created_at']


class LeaveRequestSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.full_name', read_only=True, default='')
    employee_name = serializers.CharField(source='employee.full_name', read_only=True, default='')
    approved_by_name = serializers.CharField(source='approved_by.full_name', read_only=True, default='')

    class Meta:
        model = LeaveRequest
        fields = '__all__'
        read_only_fields = ['id', 'created_at', 'updated_at']


class HolidayAssignmentSerializer(serializers.ModelSerializer):
    class_room_name = serializers.CharField(source='class_room.name', read_only=True)

    class Meta:
        model = HolidayAssignment
        fields = '__all__'
        read_only_fields = ['id', 'created_at']


class AttendanceSummarySerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.full_name', read_only=True, default='')
    roll_no = serializers.CharField(source='student.roll_no', read_only=True, default='')
    class_room_name = serializers.CharField(source='class_room.name', read_only=True, default='')
    exam_name = serializers.CharField(source='exam.name', read_only=True, default='')

    class Meta:
        model = AttendanceSummary
        fields = '__all__'
        read_only_fields = ['id', 'created_at', 'updated_at']
