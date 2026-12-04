import logging

from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db.models import Count, Q

logger = logging.getLogger(__name__)
from config.scoping import AcademicYearDateRangeMixin, _selected_year
from .models import Attendance, LeaveRequest, HolidayAssignment, AttendanceSummary
from .serializers import (
    AttendanceSerializer, LeaveRequestSerializer, HolidayAssignmentSerializer,
    AttendanceSummarySerializer
)


class AttendanceViewSet(viewsets.ModelViewSet):
    queryset = Attendance.objects.select_related(
        'student', 'student__academic_year', 'teacher', 'marked_by'
    ).all()
    serializer_class = AttendanceSerializer
    filterset_fields = ['student', 'teacher', 'date', 'status', 'is_student', 'marked_by']
    search_fields = ['student__first_name', 'student__last_name', 'remarks']
    ordering_fields = ['date', 'created_at']

    def get_queryset(self):
        qs = super().get_queryset()
        is_student_param = self.request.query_params.get('is_student')
        is_student_query = is_student_param is not None and str(is_student_param).strip().lower() in ('0', 'false', 'no')
        if not self.request.query_params.get('student') and not is_student_query and not self.request.query_params.get('teacher'):
            # Attendance rows hang off the student, and promotion moves the
            # student - not the row - into the new session. Filtering by the
            # student's *current* academic_year therefore dragged last year's
            # register into the new session. The session's date window is what
            # actually says when a register was marked, so use that and keep
            # teacher attendance out unless a teacher was asked for.
            year = _selected_year(self.request)
            if year is not None and self.request.query_params.get('all_years') != 'true':
                qs = qs.filter(
                    is_student=True,
                    date__gte=year.start_date,
                    date__lte=year.end_date,
                )
        class_room = self.request.query_params.get('class_room')
        if class_room:
            try:
                class_room = int(class_room)
            except (TypeError, ValueError):
                from rest_framework.exceptions import ValidationError
                raise ValidationError({'class_room': 'Must be a numeric ID.'})
            from apps.students.models import Student
            student_ids = Student.objects.filter(
                current_class_id=class_room, is_active=True
            ).values_list('id', flat=True)
            qs = qs.filter(student_id__in=student_ids)
        return qs

    @action(detail=False, methods=['post'])
    def bulk_save(self, request):
        records = request.data.get('records', [])
        if not records:
            return Response({'error': 'No records provided'}, status=status.HTTP_400_BAD_REQUEST)
        created = 0
        updated = 0
        student_ids = set()
        summary_failures = []
        for rec in records:
            student_id = rec.get('student')
            teacher_id = rec.get('teacher')
            date = rec.get('date')
            if (not student_id and not teacher_id) or not date:
                continue
            defaults = {
                'status': rec.get('status', 'Present'),
                'date_bs': rec.get('date_bs', ''),
                'remarks': rec.get('remarks', ''),
                'check_in': rec.get('check_in') or None,
                'check_out': rec.get('check_out') or None,
                'marked_by': request.user if request.user.is_authenticated else None,
            }
            if teacher_id:
                defaults['is_student'] = False
                obj, was_created = Attendance.objects.update_or_create(
                    teacher_id=teacher_id,
                    date=date,
                    defaults=defaults,
                )
            else:
                student_ids.add(student_id)
                defaults['is_student'] = rec.get('is_student', True)
                obj, was_created = Attendance.objects.update_or_create(
                    student_id=student_id,
                    date=date,
                    defaults=defaults,
                )
            if was_created:
                created += 1
            else:
                updated += 1

        # Auto-update AttendanceSummary for affected students
        if student_ids:
            from apps.students.models import Student
            from datetime import date as date_type
            for sid in student_ids:
                try:
                    student = Student.objects.get(id=sid)
                    class_room = student.current_class
                    if not class_room:
                        continue
                    # Count attendance for this student in the current academic year
                    today = date_type.today()
                    att_qs = Attendance.objects.filter(student_id=sid, date__year=today.year, is_student=True)
                    total_days = att_qs.count()
                    present_days = att_qs.filter(status__in=['Present', 'Late']).count()
                    # Update or create summary
                    AttendanceSummary.objects.update_or_create(
                        student_id=sid,
                        class_room=class_room,
                        defaults={
                            'total_days': total_days,
                            'present_days': present_days,
                            'academic_year': student.academic_year,
                        }
                    )
                except Exception:
                    logger.exception('Attendance saved but summary recalculation failed for student %s', sid)
                    summary_failures.append(sid)

        return Response({'created': created, 'updated': updated,
                         'total': created + updated,
                         'summary_failures': summary_failures})


class LeaveRequestViewSet(AcademicYearDateRangeMixin, viewsets.ModelViewSet):
    """Leave requests are dated, so a session owns the leaves that fell inside it."""

    session_date_field = 'start_date'
    queryset = LeaveRequest.objects.select_related(
        'student', 'employee', 'approved_by'
    ).all()
    serializer_class = LeaveRequestSerializer
    filterset_fields = ['student', 'employee', 'leave_type', 'status', 'approved_by']
    search_fields = ['reason', 'student__first_name', 'student__last_name']
    ordering_fields = ['created_at', 'start_date', 'end_date']


class HolidayAssignmentViewSet(viewsets.ModelViewSet):
    queryset = HolidayAssignment.objects.select_related('class_room').all()
    serializer_class = HolidayAssignmentSerializer
    filterset_fields = ['class_room', 'date']
    search_fields = ['reason', 'class_room__name']
    ordering_fields = ['date', 'created_at']


class AttendanceSummaryViewSet(viewsets.ModelViewSet):
    queryset = AttendanceSummary.objects.select_related(
        'student', 'class_room', 'exam', 'academic_year'
    ).all()
    serializer_class = AttendanceSummarySerializer
    filterset_fields = ['student', 'class_room', 'exam', 'academic_year']
    ordering_fields = ['created_at', 'updated_at']

    def get_queryset(self):
        qs = super().get_queryset()
        class_room = self.request.query_params.get('class_room')
        if class_room:
            qs = qs.filter(class_room_id=class_room)
        exam = self.request.query_params.get('exam')
        if exam:
            qs = qs.filter(exam_id=exam)
        academic_year = self.request.query_params.get('academic_year')
        if academic_year:
            qs = qs.filter(academic_year_id=academic_year)
        return qs

    @action(detail=False, methods=['post'])
    def bulk_save(self, request):
        records = request.data.get('records', [])
        if not records:
            return Response({'error': 'No records provided'}, status=status.HTTP_400_BAD_REQUEST)
        created = 0
        updated = 0
        for rec in records:
            student_id = rec.get('student')
            class_room_id = rec.get('class_room')
            exam_id = rec.get('exam')
            if not student_id or not class_room_id:
                continue
            defaults = {
                'total_days': rec.get('total_days', 0),
                'present_days': rec.get('present_days', 0),
            }
            if exam_id:
                defaults['exam_id'] = exam_id
            if rec.get('academic_year'):
                defaults['academic_year_id'] = rec['academic_year']
            lookup = {'student_id': student_id, 'class_room_id': class_room_id}
            if exam_id:
                lookup['exam_id'] = exam_id
            obj, was_created = AttendanceSummary.objects.update_or_create(
                **lookup, defaults=defaults
            )
            if was_created:
                created += 1
            else:
                updated += 1
        return Response({'created': created, 'updated': updated, 'total': created + updated})

    @action(detail=False, methods=['post'])
    def calculate(self, request):
        from config.permissions import require_roles
        require_roles(request, 'ADMIN', 'TEACHER')
        """Auto-calculate attendance summary from daily attendance records"""
        class_room_id = request.data.get('class_room')
        academic_year_id = request.data.get('academic_year')
        if not class_room_id:
            return Response({'error': 'class_room is required'}, status=status.HTTP_400_BAD_REQUEST)
        from apps.students.models import Student
        students = Student.objects.filter(current_class_id=class_room_id, is_active=True)
        if academic_year_id:
            students = students.filter(academic_year_id=academic_year_id)
        student_ids = list(students.values_list('id', flat=True))
        att_qs = Attendance.objects.filter(
            student_id__in=student_ids, is_student=True, date__year__gte=2024
        )
        counts = att_qs.values('student_id').annotate(
            total=Count('id'),
            present=Count('id', filter=Q(status__in=['Present', 'Late'])),
        )
        cmap = {c['student_id']: c for c in counts}
        created = 0
        updated = 0
        for student in students:
            c = cmap.get(student.id, {})
            total = c.get('total', 0)
            present = c.get('present', 0)
            defaults = {
                'total_days': total,
                'present_days': present,
                'academic_year_id': academic_year_id or student.academic_year_id,
            }
            existing = AttendanceSummary.objects.filter(
                student=student, class_room=student.current_class, exam__isnull=True
            ).first()
            if existing:
                for key, value in defaults.items():
                    setattr(existing, key, value)
                existing.save()
                updated += 1
            else:
                AttendanceSummary.objects.create(
                    student=student, class_room=student.current_class, exam=None, **defaults
                )
                created += 1
        return Response({'created': created, 'updated': updated, 'total': created + updated})
