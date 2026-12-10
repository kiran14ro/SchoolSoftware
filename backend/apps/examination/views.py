import math
import re

from rest_framework import viewsets, status
from rest_framework.views import APIView
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.http import HttpResponse
from config.scoping import AcademicYearScopedMixin
from .models import (ExamType, Exam, Subject, MarksEntry, Grade, ProgressCard,
                     Remark, ExtraSubjectMark, ExamRoutine, ClassRoutine,
                     CASActivity, CASMark, LearningEvaluation, Division,
                     ExamPlacement)
from .serializers import (ExamTypeSerializer, ExamSerializer, ExamListSerializer,
                           SubjectSerializer, MarksEntrySerializer, BulkMarksEntrySerializer,
                           GradeSerializer, ProgressCardSerializer, RemarkSerializer, ExtraSubjectMarkSerializer,
                           ExamRoutineSerializer, ClassRoutineSerializer,
                           CASActivitySerializer, CASMarkSerializer, LearningEvaluationSerializer,
                           DivisionSerializer, ExamPlacementSerializer)


def _norm_name(value):
    """Normalised key for matching a subject name coming from an Excel header."""
    return re.sub(r'[^0-9a-z\u0900-\u097f]+', '', str(value or '').lower())


def _ceil_int(value):
    try:
        return int(math.ceil(float(value or 0)))
    except (TypeError, ValueError):
        return 0


def _get_exam_for_request(request, pk):
    """Fetch an Exam honouring the academic-year scoping but NOT the ViewSet
    filterset (which would collide with `class_room`/`section` report params)."""
    from django.shortcuts import get_object_or_404
    qs = Exam.objects.all()
    academic_year = request.query_params.get('academic_year')
    if academic_year:
        qs = qs.filter(academic_year_id=academic_year)
    elif getattr(request, 'academic_year', None):
        qs = qs.filter(academic_year=request.academic_year)
    return get_object_or_404(qs, pk=pk)


class ExamTypeViewSet(viewsets.ModelViewSet):
    queryset = ExamType.objects.all()
    serializer_class = ExamTypeSerializer
    search_fields = ['name', 'code']

    def get_queryset(self):
        qs = super().get_queryset()
        academic_year = self.request.query_params.get('academic_year')
        if academic_year:
            qs = qs.filter(Q(academic_year_id=academic_year) | Q(academic_year__isnull=True))
        elif self.request.academic_year:
            qs = qs.filter(Q(academic_year=self.request.academic_year) | Q(academic_year__isnull=True))
        return qs


class ExamViewSet(viewsets.ModelViewSet):
    queryset = Exam.objects.select_related('exam_type', 'academic_year', 'class_room').all()
    filterset_fields = ['exam_type', 'academic_year', 'class_room', 'is_published']
    search_fields = ['name']
    permission_classes = [IsAuthenticated]

    def get_serializer_class(self):
        if self.action == 'list':
            return ExamListSerializer
        return ExamSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        academic_year = self.request.query_params.get('academic_year')
        class_room = self.request.query_params.get('class_room')
        exam_type = self.request.query_params.get('exam_type')
        if academic_year:
            qs = qs.filter(academic_year_id=academic_year)
        elif self.request.academic_year:
            qs = qs.filter(academic_year=self.request.academic_year)
        if class_room:
            qs = qs.filter(class_room_id=class_room)
        if exam_type:
            qs = qs.filter(exam_type_id=exam_type)
        return qs

    @action(detail=False, methods=['post'])
    def ensure_exam(self, request):
        academic_year_id = request.data.get('academic_year')
        class_room_id = request.data.get('class_room')
        exam_type_id = request.data.get('exam_type')

        if not all([academic_year_id, class_room_id, exam_type_id]):
            return Response(
                {'detail': 'academic_year, class_room, and exam_type are required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        from apps.students.models import AcademicYear, ClassRoom
        from django.utils import timezone

        academic_year = AcademicYear.objects.filter(id=academic_year_id).first()
        class_room = ClassRoom.objects.filter(id=class_room_id).first()
        exam_type = ExamType.objects.filter(id=exam_type_id).first()

        if not academic_year or not class_room or not exam_type:
            return Response(
                {'detail': 'Invalid academic_year, class_room, or exam_type.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        exam = Exam.objects.filter(
            academic_year=academic_year,
            exam_type_id=exam_type_id
        ).filter(
            Q(class_room=class_room) | Q(class_room__isnull=True)
        ).first()

        if not exam:
            today = timezone.localdate()
            exam = Exam.objects.create(
                name=f'{exam_type.name} - {class_room.name} ({academic_year.name})',
                exam_type=exam_type,
                academic_year=academic_year,
                class_room=class_room,
                start_date=today,
                end_date=today,
                is_published=False,
            )

        return Response(ExamSerializer(exam).data)

    @action(detail=False, methods=['post'])
    def delete_session_data(self, request):
        from config.permissions import require_roles
        require_roles(request, 'ADMIN')
        """Delete every examination record for one academic session.

        Exam types, subjects and grades are setup data and are left untouched.
        Everything that belongs to an Exam (marks, cards, routines, remarks,
        CAS, placements, learning evaluations) plus year-level class routines
        is removed in one transaction.
        """
        from apps.students.models import AcademicYear
        from .models import (
            CASActivity, CASMark, ClassRoutine, ExamPlacement, ExamRoutine,
            ExtraSubjectMark, LearningEvaluation, MarksEntry, ProgressCard, Remark,
        )

        year_id = request.data.get('academic_year') or request.query_params.get('academic_year')
        if not year_id:
            return Response({'detail': 'academic_year is required.'}, status=status.HTTP_400_BAD_REQUEST)
        year = AcademicYear.objects.filter(id=year_id).first()
        if not year:
            return Response({'detail': 'Academic year not found.'}, status=status.HTTP_404_NOT_FOUND)

        exam_q = Q(exam__academic_year=year)
        with transaction.atomic():
            counts = {
                'cas_marks': CASMark.objects.filter(activity__exam__academic_year=year).count(),
                'cas_activities': CASActivity.objects.filter(exam__academic_year=year).count(),
                'marks': MarksEntry.objects.filter(exam_q).count(),
                'progress_cards': ProgressCard.objects.filter(exam_q).count(),
                'remarks': Remark.objects.filter(exam_q).count(),
                'extra_subject_marks': ExtraSubjectMark.objects.filter(exam_q).count(),
                'exam_routines': ExamRoutine.objects.filter(exam_q).count(),
                'learning_evaluations': LearningEvaluation.objects.filter(exam_q).count(),
                'exam_placements': ExamPlacement.objects.filter(academic_year=year).count(),
                'class_routines': ClassRoutine.objects.filter(academic_year=year).count(),
                'exams': Exam.objects.filter(academic_year=year).count(),
            }
            # Children first; the Exam deletes cascade the rest as a safety net.
            CASMark.objects.filter(activity__exam__academic_year=year).delete()
            CASActivity.objects.filter(exam__academic_year=year).delete()
            MarksEntry.objects.filter(exam_q).delete()
            ProgressCard.objects.filter(exam_q).delete()
            Remark.objects.filter(exam_q).delete()
            ExtraSubjectMark.objects.filter(exam_q).delete()
            ExamRoutine.objects.filter(exam_q).delete()
            LearningEvaluation.objects.filter(exam_q).delete()
            ExamPlacement.objects.filter(academic_year=year).delete()
            ClassRoutine.objects.filter(academic_year=year).delete()
            Exam.objects.filter(academic_year=year).delete()

        return Response({
            'detail': f'Examination data for {year.name} deleted.',
            'deleted': counts,
        })

    @action(detail=True, methods=['post'])
    def generate_progress(self, request, pk=None):
        from .academic_utils import compute_student_report
        from apps.students.models import Student, ClassRoom

        exam = _get_exam_for_request(request, self.kwargs['pk'])
        if exam.class_room:
            class_room = exam.class_room
        else:
            class_room = ClassRoom.objects.filter(id=request.query_params.get('class_room')).first()
            if not class_room:
                return Response(
                    {'detail': 'class_room is required for this exam.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

        all_subjects = list(Subject.objects.filter(class_rooms=class_room))
        students_qs = Student.objects.filter(
            current_class=class_room, is_active=True, academic_year=exam.academic_year
        )
        section_id = request.query_params.get('section')
        if section_id:
            students_qs = students_qs.filter(section_id=section_id)
        students = list(students_qs.order_by('roll_no', 'admission_no'))

        marks_qs = MarksEntry.objects.filter(exam=exam, student__in=students).select_related('subject')
        marks_by_student = {}
        for mark in marks_qs:
            marks_by_student.setdefault(mark.student_id, {})[mark.subject_id] = mark

        grades = list(Grade.objects.all())

        created = 0
        updated = 0
        progress_cards = []

        for student in students:
            report = compute_student_report(
                student.id,
                marks_by_student.get(student.id, {}),
                all_subjects,
                grades,
            )
            progress, was_created = ProgressCard.objects.update_or_create(
                exam=exam,
                student=student,
                defaults={
                    'total_marks_obtained': report['obtained'],
                    'total_full_marks': report['full'],
                    'percentage': report['pct'],
                    'grade': report['grade'],
                    'grade_point': report['gpa'],
                    'gpa': report['gpa'],
                    'failed_subjects': ', '.join(report['failed_subjects']),
                }
            )
            progress_cards.append(progress)
            if was_created:
                created += 1
            else:
                updated += 1

        progress_cards.sort(key=lambda pc: pc.total_marks_obtained, reverse=True)
        for idx, card in enumerate(progress_cards, start=1):
            card.rank = idx
        ProgressCard.objects.bulk_update(progress_cards, ['rank'])

        return Response({
            'message': f'Progress cards generated. Created: {created}, Updated: {updated}',
            'created': created,
            'updated': updated,
        }, status=status.HTTP_200_OK)

    @action(detail=True, methods=['get'])
    def academic_report(self, request, pk=None):
        # A signed-in pupil reads their own card through my_report only, which
        # works out who is asking from the account itself. Refusing here means
        # editing the query string can never reach another pupil's marks.
        if getattr(request.user, 'role', '') in ('STUDENT', 'PARENT'):
            return Response(
                {'detail': 'Portal users must use the my_report endpoint.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        exam = _get_exam_for_request(request, self.kwargs['pk'])
        return self._build_academic_report(
            exam,
            section_id=request.query_params.get('section'),
            class_room_id=request.query_params.get('class_room'),
            student_id=request.query_params.get('student'),
            subject_id=request.query_params.get('subject'),
        )

    @action(detail=True, methods=['get'])
    def my_report(self, request, pk=None):
        """The report card of the pupil behind this login - never anyone else's.

        The account decides which pupil this is, so no query parameter can
        name a different student. A parent with several children may pick
        between their own with ?student=; any other id is refused.
        """
        role = getattr(request.user, 'role', '')
        if role not in ('STUDENT', 'PARENT'):
            return Response(
                {'detail': 'Only students and parents have their own report card.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        from apps.students.models import Student

        if role == 'STUDENT':
            mine = list(Student.objects.filter(user=request.user, is_active=True))
        else:
            phone = (request.user.phone or '').strip()
            mine = (
                list(
                    Student.objects.filter(guardian_phone=phone, is_active=True)
                    .order_by('roll_no', 'admission_no')
                )
                if phone else []
            )
        if not mine:
            return Response(
                {'detail': 'No student is linked to this account.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        wanted = request.query_params.get('student')
        if wanted and str(wanted) not in {str(s.id) for s in mine}:
            return Response(
                {'detail': 'You may only read your own report card.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        student = next((s for s in mine if str(s.id) == str(wanted)), mine[0])

        exam = _get_exam_for_request(request, self.kwargs['pk'])
        class_room = student.current_class
        if not class_room:
            return Response(
                {'detail': 'This student has no class yet.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if exam.class_room_id and exam.class_room_id != class_room.id:
            return Response(
                {'detail': "This exam does not cover the student's class."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # The class comes from the pupil's own record, never from the query.
        return self._build_academic_report(
            exam,
            section_id=None,
            class_room_id=str(class_room.id),
            student_id=str(student.id),
            subject_id=request.query_params.get('subject'),
        )

    def _build_academic_report(self, exam, section_id, class_room_id, student_id, subject_id):
        from django.db.models import Q as _Q
        from apps.students.models import Student, ClassRoom
        from apps.students.serializers import StudentSerializer
        from apps.school.models import SchoolProfile
        from apps.school.serializers import SchoolProfileSerializer
        from apps.attendance.models import AttendanceSummary
        from .academic_utils import compute_student_report

        if exam.class_room:
            class_room = exam.class_room
        else:
            class_room = ClassRoom.objects.filter(id=class_room_id).first() if class_room_id else None
            if not class_room:
                return Response(
                    {'detail': 'class_room is required for this exam.'},
                    status=status.HTTP_400_BAD_REQUEST
                )

        students_qs = Student.objects.filter(
            current_class=class_room,
            is_active=True,
        ).select_related('current_class', 'section', 'academic_year', 'batch', 'group')
        # When viewing a specific student's own report (my_report), do not
        # filter by the exam's academic year - the student may belong to a
        # different session than the exam. Only filter by academic year when
        # browsing the whole class (academic_report).
        if not student_id:
            students_qs = students_qs.filter(academic_year=exam.academic_year)
        if section_id:
            students_qs = students_qs.filter(section_id=section_id)
        if student_id:
            students_qs = students_qs.filter(id=student_id)
        students = list(students_qs.order_by('roll_no', 'admission_no'))

        subjects_qs = Subject.objects.filter(class_rooms=class_room)
        if subject_id:
            subjects_qs = subjects_qs.filter(id=subject_id)
        subjects = list(subjects_qs.order_by('order', 'name'))

        marks_qs = MarksEntry.objects.filter(
            exam=exam, student__in=students, subject__in=subjects
        ).select_related('subject')
        marks_by_student = {}
        for m in marks_qs:
            marks_by_student.setdefault(m.student_id, {})[m.subject_id] = m

        cas_activities = list(CASActivity.objects.filter(exam=exam, subject__in=subjects))
        cas_marks_qs = CASMark.objects.filter(
            activity__in=cas_activities, student__in=students
        ).select_related('activity', 'activity__subject')
        cas_by_student = {}
        for cm in cas_marks_qs:
            cas_by_student.setdefault(cm.student_id, {}).setdefault(cm.activity.subject_id, []).append(
                float(cm.obtained_marks or 0)
            )

        progress_map = {
            pc.student_id: pc for pc in ProgressCard.objects.filter(exam=exam, student__in=students)
        }
        remark_map = {
            r.student_id: r for r in Remark.objects.filter(exam=exam, student__in=students)
        }
        # Percentage-band remarks (no student/exam): highest band at or below
        # the student's percentage is applied automatically where the student
        # has no remark of their own.
        band_remarks = sorted(
            Remark.objects.filter(student__isnull=True, percentage__isnull=False),
            key=lambda r: -float(r.percentage),
        )
        extras_map = {}
        for e in ExtraSubjectMark.objects.filter(exam=exam, student__in=students):
            extras_map.setdefault(e.student_id, []).append(e)

        evaluations_map = {}
        for ev in LearningEvaluation.objects.filter(exam=exam, student__in=students).select_related('subject'):
            evaluations_map.setdefault(ev.student_id, []).append({
                'id': ev.id,
                'subject': ev.subject_id,
                'subject_name': ev.subject.name,
                'competency': ev.competency,
                'learning_indicator': ev.learning_indicator,
                'achievement_level': ev.achievement_level,
                'teacher_observation': ev.teacher_observation,
                'improvement_plan': ev.improvement_plan,
            })

        attendance_qs = AttendanceSummary.objects.filter(
            class_room=class_room, student__in=students
        ).filter(_Q(exam=exam) | _Q(exam__isnull=True))
        att_map = {}
        att_priority = {}
        for a in attendance_qs:
            p = 2 if a.exam_id == exam.id else 1
            if att_priority.get(a.student_id, 0) < p:
                att_priority[a.student_id] = p
                att_map[a.student_id] = a

        grades = list(Grade.objects.all())
        divisions = list(Division.objects.all())
        school = SchoolProfile.objects.first()

        student_data = []
        for student in students:
            report = compute_student_report(
                student.id,
                marks_by_student.get(student.id, {}),
                subjects,
                grades,
                cas_by_subject=cas_by_student.get(student.id, {}),
                extra_subjects=extras_map.get(student.id, []),
            )
            pc = progress_map.get(student.id)
            if pc:
                report['rank'] = pc.rank
                report['persisted_pct'] = float(pc.percentage) if pc.percentage is not None else None
            else:
                report['rank'] = None
                report['persisted_pct'] = None

            att = att_map.get(student.id)
            attendance = None
            if att:
                total = att.total_days or 0
                present = att.present_days or 0
                attendance = {
                    'total_days': total,
                    'present_days': present,
                    'absent_days': max(total - present, 0),
                    'pct': round((present / total) * 100, 1) if total > 0 else 0,
                }

            remark = remark_map.get(student.id)
            if remark is None and band_remarks:
                pct = report.get('pct') or 0
                remark = next(
                    (b for b in band_remarks if float(b.percentage) <= float(pct)),
                    None,
                )
            evaluations = evaluations_map.get(student.id, [])

            student_data.append({
                'profile': StudentSerializer(student).data,
                'report': report,
                'attendance': attendance,
                'cas': {
                    'activities': [{
                        'id': act.id,
                        'subject': act.subject_id,
                        'subject_name': act.subject.name,
                        'title': act.title,
                        'activity_type': act.activity_type,
                        'max_marks': float(act.max_marks or 0),
                        'weight': float(act.weight or 0),
                    } for act in cas_activities],
                    'marks_by_student': {
                        s_id: {
                            str(sub_id): round(sum(float(m) for m in vals), 2)
                            for sub_id, vals in per_sub.items()
                        }
                        for s_id, per_sub in cas_by_student.items()
                    },
                },
                'learning_evaluations': evaluations,
                'remark': {
                    'academic_performance': remark.academic_performance,
                    'discipline': remark.discipline,
                    'behaviour': remark.behaviour,
                    'leadership': remark.leadership,
                    'creativity': remark.creativity,
                    'communication': remark.communication,
                    'homework': remark.homework,
                    'participation': remark.participation,
                    'attendance_comment': remark.attendance_comment,
                    'improvement_areas': remark.improvement_areas,
                    'strengths': remark.strengths,
                    'final_remark': remark.final_remark,
                } if remark else None,
            })

        with_marks = [s for s in student_data if s['report']['status'] in ('PASS', 'NG')]
        total = len(students)
        passed = sum(1 for s in with_marks if s['report']['status'] == 'PASS')
        failed = sum(1 for s in with_marks if s['report']['status'] == 'NG')
        gpas = [s['report']['gpa'] for s in with_marks if s['report']['status'] == 'PASS']
        avg_gpa = round(sum(gpas) / len(gpas), 2) if gpas else 0.0
        pass_rate = round((passed / total) * 100, 1) if total else 0.0
        topper = None
        if with_marks:
            topper = max(with_marks, key=lambda s: (s['report']['pct'], s['report']['gpa']))
            topper = {
                'student': topper['profile']['id'],
                'student_name': topper['profile']['full_name'],
                'roll_no': topper['profile']['roll_no'],
                'pct': topper['report']['pct'],
                'grade': topper['report']['grade'],
                'gpa': topper['report']['gpa'],
            }

        return Response({
            'exam': {
                'id': exam.id,
                'name': exam.name,
                'exam_type_name': exam.exam_type.name if exam.exam_type else '',
                'academic_year_name': exam.academic_year.name if exam.academic_year else '',
                'class_room_name': class_room.name if class_room else '',
                'start_date': str(exam.start_date) if exam.start_date else None,
                'start_date_bs': exam.start_date_bs,
                'is_published': exam.is_published,
            },
            'school': SchoolProfileSerializer(school).data if school else None,
            'grades': GradeSerializer(grades, many=True).data,
            'divisions': DivisionSerializer(divisions, many=True).data,
            'subjects': SubjectSerializer(subjects, many=True).data,
            'students': student_data,
            'totals': {
                'total': total,
                'passed': passed,
                'failed': failed,
                'pass_rate': pass_rate,
                'avg_gpa': avg_gpa,
                'topper': topper,
            },
        })


class SubjectViewSet(viewsets.ModelViewSet):
    queryset = Subject.objects.prefetch_related('class_rooms').all()
    serializer_class = SubjectSerializer
    filterset_fields = ['is_optional', 'has_practical']
    search_fields = ['name', 'code']

    def get_queryset(self):
        qs = super().get_queryset()
        class_room_id = self.request.query_params.get('class_room')
        academic_year = self.request.query_params.get('academic_year')
        if academic_year:
            qs = qs.filter(Q(academic_year_id=academic_year) | Q(academic_year__isnull=True))
        elif self.request.academic_year:
            qs = qs.filter(Q(academic_year=self.request.academic_year) | Q(academic_year__isnull=True))
        if class_room_id:
            qs = qs.filter(class_rooms__id=class_room_id).distinct()
            if not qs.exists():
                qs = self.queryset
        return qs


class MarksEntryViewSet(viewsets.ModelViewSet):
    queryset = MarksEntry.objects.select_related('exam', 'exam__academic_year', 'exam__exam_type', 'student', 'subject', 'entered_by').all()
    serializer_class = MarksEntrySerializer
    filterset_fields = ['exam', 'student', 'subject', 'exam__academic_year']

    def get_queryset(self):
        qs = super().get_queryset()
        academic_year = self.request.query_params.get('academic_year') or self.request.query_params.get('exam__academic_year')
        has_exam_filter = self.request.query_params.get('exam')
        if not academic_year and not has_exam_filter:
            if self.request.academic_year:
                qs = qs.filter(exam__academic_year=self.request.academic_year)
        elif academic_year:
            qs = qs.filter(exam__academic_year_id=academic_year)
        student_class = self.request.query_params.get('student__current_class')
        if student_class:
            qs = qs.filter(student__current_class_id=student_class)
        student_section = self.request.query_params.get('student__section')
        if student_section:
            qs = qs.filter(student__section_id=student_section)
        subject = self.request.query_params.get('subject')
        if subject:
            qs = qs.filter(subject_id=subject)
        return qs

    @action(detail=False, methods=['get'])
    def marks_entry_data(self, request):
        academic_year_id = request.query_params.get('academic_year')
        class_room_id = request.query_params.get('class_room')
        section_id = request.query_params.get('section')
        exam_type_id = request.query_params.get('exam_type')
        subject_id = request.query_params.get('subject')

        if not all([academic_year_id, class_room_id, exam_type_id, subject_id]):
            return Response(
                {'detail': 'academic_year, class_room, exam_type, and subject are required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        from apps.students.models import AcademicYear, ClassRoom, Section, Student
        from django.shortcuts import get_object_or_404

        academic_year = get_object_or_404(AcademicYear, pk=academic_year_id)
        class_room = get_object_or_404(ClassRoom, pk=class_room_id)
        subject = get_object_or_404(Subject, pk=subject_id)

        if subject.class_rooms.exists() and not subject.class_rooms.filter(id=class_room_id).exists():
            return Response(
                {'detail': f'Subject "{subject.name}" is not assigned to class "{class_room.name}".'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if section_id and not class_room.sections.filter(id=section_id).exists():
            return Response(
                {'detail': f'Selected section does not belong to class "{class_room.name}".'},
                status=status.HTTP_400_BAD_REQUEST
            )

        exam = Exam.objects.filter(
            academic_year=academic_year,
            exam_type_id=exam_type_id
        ).filter(
            Q(class_room=class_room) | Q(class_room__isnull=True)
        ).first()
        if not exam:
            exam_type_obj = ExamType.objects.filter(id=exam_type_id).first()
            if not exam_type_obj:
                return Response({
                    'exam': None,
                    'marks': [],
                    'students': [],
                    'message': f'Exam type not found.'
                })
            from django.utils import timezone
            today = timezone.localdate()
            exam_name = f'{exam_type_obj.name} - {class_room.name} ({academic_year.name})'
            exam = Exam.objects.create(
                name=exam_name,
                exam_type=exam_type_obj,
                academic_year=academic_year,
                class_room=class_room,
                start_date=today,
                end_date=today,
                is_published=False,
            )

        student_qs = Student.objects.filter(
            academic_year=academic_year,
            current_class=class_room,
            is_active=True
        )
        if section_id:
            student_qs = student_qs.filter(section_id=section_id)
        student_objs = list(student_qs.order_by('roll_no', 'admission_no'))
        from apps.students.serializers import StudentListSerializer
        students = StudentListSerializer(student_objs, many=True).data

        student_ids = [s['id'] for s in students]
        marks = list(MarksEntry.objects.filter(
            exam=exam,
            student_id__in=student_ids,
            subject=subject
        ).select_related('student', 'subject').values(
            'id', 'exam', 'student', 'subject',
            'theory_marks', 'practical_marks', 'total_marks',
            'grade', 'grade_point', 'remarks'
        ))

        return Response({
            'exam': ExamListSerializer(exam).data,
            'students': students,
            'marks': marks,
            'subject': SubjectSerializer(subject).data,
        })

    @action(detail=False, methods=['post'])
    def import_excel(self, request):
        """Import marks from a parsed Excel sheet, creating missing fields.

        The worksheet is the source of truth: a class, section, exam type,
        subject or student that is not in the database yet is created from the
        sheet instead of being dropped as an unmapped column/row. Existing rows
        are reused, so re-importing never duplicates marks.
        """
        from apps.students.models import AcademicYear, ClassRoom, Section, Student
        from apps.examination.exam_schedule import ensure_exam_for

        payload = request.data
        academic_year_id = payload.get('academic_year')
        class_name = str(payload.get('class_name') or '').strip()
        exam_type_name = str(payload.get('exam_type_name') or '').strip()
        if not academic_year_id or not class_name or not exam_type_name:
            return Response(
                {'detail': 'academic_year, class_name and exam_type_name are required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        year = AcademicYear.objects.filter(id=academic_year_id).first()
        if not year:
            return Response({'detail': 'Academic year not found.'}, status=status.HTTP_400_BAD_REQUEST)

        created = {'class_room': False, 'section': False, 'exam_type': False,
                   'exam': False, 'subjects': [], 'students': []}

        with transaction.atomic():
            class_room, class_created = ClassRoom.objects.get_or_create(
                name__iexact=class_name,
                defaults={'name': class_name, 'order': ClassRoom.objects.count() + 1},
            )
            created['class_room'] = class_created

            section = None
            section_name = str(payload.get('section_name') or '').strip()
            if section_name:
                section, sec_created = Section.objects.get_or_create(name__iexact=section_name, defaults={'name': section_name})
                section.class_rooms.add(class_room)
                created['section'] = sec_created

            exam_type, et_created = ExamType.objects.get_or_create(
                name__iexact=exam_type_name,
                academic_year=year,
                defaults={
                    'name': exam_type_name,
                    'month': str(payload.get('exam_month') or '').strip(),
                    'order': ExamType.objects.filter(academic_year=year).count() + 1,
                },
            )
            created['exam_type'] = et_created
            exam_month = str(payload.get('exam_month') or '').strip()
            if exam_month and not exam_type.month:
                exam_type.month = exam_month
                exam_type.save(update_fields=['month'])

            exam = Exam.objects.filter(
                academic_year=year, exam_type=exam_type,
            ).filter(Q(class_room=class_room) | Q(class_room__isnull=True)).order_by('id').first()
            if not exam:
                exam = ensure_exam_for(year, class_room, exam_type)
                created['exam'] = True

            # --- subjects: one per distinct Excel column name -----------------
            subjects_by_key = {}
            for definition in payload.get('subjects', []):
                name = str(definition.get('name') or '').strip()
                if not name:
                    continue
                has_practical = bool(definition.get('has_practical'))
                full_marks = _ceil_int(definition.get('full_marks')) or 100
                practical_marks = _ceil_int(definition.get('practical_marks')) or 0
                # The sheet is the source of truth for the maximum marks too.
                # A 75-mark theory column stored as "out of 100" silently turns
                # every pass into an NG on the 0-34.99% grade band.
                subject, subject_created = Subject.objects.get_or_create(
                    name__iexact=name,
                    academic_year=year,
                    defaults={
                        'name': name,
                        'code': _norm_name(name)[:20].upper() or 'SUB',
                        'full_marks': full_marks,
                        'pass_marks': round(full_marks * 0.35),
                        'practical_marks': practical_marks if has_practical else 0,
                        'practical_pass_marks': round(practical_marks * 0.35) if has_practical else 0,
                        'has_practical': has_practical,
                        'publish': True,
                        'order': Subject.objects.filter(academic_year=year).count() + 1,
                    },
                )
                subject.class_rooms.add(class_room)
                changed = False
                if subject.full_marks != full_marks:
                    subject.full_marks = full_marks
                    subject.pass_marks = round(full_marks * 0.35)
                    changed = True
                if has_practical and not subject.has_practical:
                    subject.has_practical = True
                    changed = True
                if has_practical and subject.practical_marks != practical_marks:
                    subject.practical_marks = practical_marks
                    subject.practical_pass_marks = round(practical_marks * 0.35)
                    changed = True
                if changed:
                    subject.save()
                if subject_created:
                    created['subjects'].append(subject.name)
                subjects_by_key[_norm_name(name)] = subject

            # --- rows ---------------------------------------------------------
            saved = []
            skipped = []
            for row in payload.get('rows', []):
                student = None
                student_id = row.get('student_id')
                if student_id:
                    student = Student.objects.filter(id=student_id).first()
                admission_no = str(row.get('admission_no') or '').strip()
                roll_no = str(row.get('roll_no') or '').strip()
                full_name = str(row.get('full_name') or '').strip()
                if not student and admission_no:
                    student = Student.objects.filter(admission_no__iexact=admission_no, academic_year=year).first()
                if not student and roll_no:
                    student = Student.objects.filter(
                        roll_no=roll_no, current_class=class_room, academic_year=year,
                    ).first()
                if not student and full_name:
                    # Match the WHOLE name. Matching only the first token would
                    # silently merge "Test Auto One" and "Test Auto Two".
                    name_parts = full_name.split()
                    student = Student.objects.filter(
                        first_name__iexact=name_parts[0],
                        last_name__iexact=' '.join(name_parts[1:]),
                        current_class=class_room,
                        academic_year=year,
                    ).first()
                if not student:
                    if not (full_name or admission_no or roll_no):
                        skipped.append('row without a name / roll / admission number')
                        continue
                    name_parts = full_name.split()
                    first_name = name_parts[0] if name_parts else 'Unknown'
                    last_name = ' '.join(name_parts[1:]) or '-'
                    new_adm = admission_no or f'XLS-{year.name.split("/")[0]}-{class_room.id}-{roll_no or Student.objects.count() + 1}'
                    if Student.objects.filter(admission_no=new_adm).exists():
                        new_adm = f'{new_adm}-{Student.objects.count() + 1}'
                    student = Student.objects.create(
                        admission_no=new_adm,
                        roll_no=roll_no,
                        first_name=first_name,
                        last_name=last_name,
                        gender='M',
                        current_class=class_room,
                        section=section,
                        academic_year=year,
                        admission_date=year.start_date,
                        admission_date_bs='',
                    )
                    created['students'].append(student.full_name)

                for mark in row.get('marks', []):
                    subject = subjects_by_key.get(_norm_name(mark.get('subject')))
                    if not subject:
                        skipped.append(f'unknown subject "{mark.get("subject")}"')
                        continue
                    kind = str(mark.get('kind') or 'theory').lower()
                    value = _ceil_int(mark.get('value'))
                    # A subject can arrive as two columns ("Theory" and
                    # "Practical"). Keep the other component instead of wiping
                    # it when the second column is processed.
                    current = MarksEntry.objects.filter(
                        exam=exam, student=student, subject=subject,
                    ).first()
                    cur_theory = float(current.theory_marks or 0) if current else 0
                    cur_practical = float(current.practical_marks or 0) if current else 0
                    theory = cur_theory if kind == 'practical' else value
                    practical = cur_practical if kind == 'theory' else value
                    if theory > subject.full_marks:
                        subject.full_marks = theory
                        subject.save(update_fields=['full_marks'])
                    if practical > subject.practical_marks:
                        subject.practical_marks = practical
                        subject.has_practical = True
                        subject.save(update_fields=['practical_marks', 'has_practical'])
                    entry, _was_created = MarksEntry.objects.update_or_create(
                        exam=exam,
                        student=student,
                        subject=subject,
                        defaults={
                            'theory_marks': theory,
                            'practical_marks': practical,
                            'remarks': str(mark.get('remarks') or ''),
                            'entered_by': request.user if request.user.is_authenticated else None,
                        },
                    )
                    saved.append(entry.id)

        return Response({
            'detail': f'{len(saved)} mark entries saved.',
            'exam': ExamSerializer(exam).data,
            'class_room': class_room.name,
            'section': section.name if section else '',
            'exam_type': exam_type.name,
            'created': created,
            'marks_saved': len(saved),
            'skipped': skipped,
        }, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['post'])
    def bulk_entry(self, request):
        serializer = BulkMarksEntrySerializer(data=request.data, many=True)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        from .models import Subject
        subject_ids = set(d['subject'] for d in serializer.validated_data)
        subjects_map = {s.id: s for s in Subject.objects.filter(id__in=subject_ids)}

        exam_ids = set(d['exam'] for d in serializer.validated_data)
        exams_map = {e.id: e for e in Exam.objects.filter(id__in=exam_ids).select_related('academic_year')}

        if request.academic_year:
            for exam_id, exam in exams_map.items():
                if exam.academic_year_id != request.academic_year.id:
                    return Response(
                        {'detail': f'Exam "{exam.name}" does not belong to the current academic session ({request.academic_year.name}).'},
                        status=status.HTTP_400_BAD_REQUEST
                    )

        errors = []
        for data in serializer.validated_data:
            subject = subjects_map.get(data['subject'])
            if not subject:
                errors.append(f"Subject {data['subject']} not found")
                continue
            t = float(data.get('theory_marks') or 0)
            p = float(data.get('practical_marks') or 0)
            if t < 0:
                errors.append(f"Subject '{subject.name}': Theory marks cannot be negative")
            elif t > float(subject.full_marks or 0):
                errors.append(f"Subject '{subject.name}': Theory marks {t} exceed max {subject.full_marks}")
            if p < 0:
                errors.append(f"Subject '{subject.name}': Practical marks cannot be negative")
            elif p > float(subject.practical_marks or 0):
                errors.append(f"Subject '{subject.name}': Practical marks {p} exceed max {subject.practical_marks}")
        if errors:
            return Response({'detail': '; '.join(errors)}, status=status.HTTP_400_BAD_REQUEST)

        created = []
        with transaction.atomic():
            for data in serializer.validated_data:
                exam_id = data.pop('exam')
                student_id = data.pop('student')
                subject_id = data.pop('subject')
                data['entered_by'] = request.user if request.user.is_authenticated else None
                obj, was_created = MarksEntry.objects.update_or_create(
                    exam_id=exam_id, student_id=student_id, subject_id=subject_id,
                    defaults=data,
                )
                obj.save()
                created.append(obj)

        return Response(
            MarksEntrySerializer(created, many=True).data,
            status=status.HTTP_201_CREATED,
        )


class GradeViewSet(viewsets.ModelViewSet):
    queryset = Grade.objects.all()
    serializer_class = GradeSerializer
    search_fields = ['name', 'description']

    def get_queryset(self):
        qs = super().get_queryset()
        academic_year = self.request.query_params.get('academic_year')
        if academic_year:
            qs = qs.filter(Q(academic_year_id=academic_year) | Q(academic_year__isnull=True))
        elif self.request.academic_year:
            qs = qs.filter(Q(academic_year=self.request.academic_year) | Q(academic_year__isnull=True))
        return qs


class ProgressCardViewSet(AcademicYearScopedMixin, viewsets.ModelViewSet):
    academic_year_lookup = 'exam__academic_year'
    # A specific exam (or exam__academic_year) already pins the session; adding
    # the running session on top would hide historical cards.
    academic_year_exempt_params = ('exam', 'exam__academic_year')
    queryset = ProgressCard.objects.select_related('exam', 'exam__academic_year', 'student').all()
    serializer_class = ProgressCardSerializer
    filterset_fields = ['exam', 'student', 'exam__academic_year']


class RemarkViewSet(viewsets.ModelViewSet):
    queryset = Remark.objects.select_related('student', 'exam', 'created_by').all()
    serializer_class = RemarkSerializer
    filterset_fields = ['exam', 'student', 'exam__academic_year']

    def get_queryset(self):
        qs = super().get_queryset()
        academic_year = self.request.query_params.get('academic_year') or self.request.query_params.get('exam__academic_year')
        if not academic_year:
            if self.request.academic_year:
                qs = qs.filter(Q(exam__academic_year=self.request.academic_year) | Q(exam__isnull=True))
        return qs

    @staticmethod
    def _grade_from_percentage(percentage):
        """Grade + GPA straight from the percentage against the grade scale."""
        from .academic_utils import resolve_grade
        if percentage is None:
            return {}
        grade = resolve_grade(list(Grade.objects.all()), float(percentage))
        if not grade:
            return {}
        return {'grade': grade.name, 'gpa': grade.grade_point}

    def perform_create(self, serializer):
        serializer.save(
            created_by=self.request.user if self.request.user.is_authenticated else None,
            **self._grade_from_percentage(serializer.validated_data.get('percentage')),
        )

    def perform_update(self, serializer):
        percentage = serializer.validated_data.get('percentage', serializer.instance.percentage)
        serializer.save(**self._grade_from_percentage(percentage))


class ExtraSubjectMarkViewSet(viewsets.ModelViewSet):
    queryset = ExtraSubjectMark.objects.select_related('student', 'exam', 'teacher').all()
    serializer_class = ExtraSubjectMarkSerializer
    filterset_fields = ['exam', 'student', 'include_in_gpa', 'status']

    def get_queryset(self):
        qs = super().get_queryset()
        academic_year = self.request.query_params.get('academic_year')
        if academic_year:
            qs = qs.filter(exam__academic_year_id=academic_year)
        elif self.request.academic_year:
            qs = qs.filter(exam__academic_year=self.request.academic_year)
        else:
            qs = qs.none()
        return qs


def _per_row_errors(errors, row_count):
    """Batch validation errors as a list that lines up with the submitted rows.

    DRF's `many=True` serializer hands back `{2: {...}}` - a dict keyed only by
    the rows that failed, so a client cannot index the response against the grid
    it sent without building the mapping itself. A routine grid is typed in by
    hand across dozens of rows and one of them is usually wrong; the caller needs
    to say "row 12 is missing a class room" without first counting the errors.

    Rows that validated come back as `{}`, so `result[i]` always describes
    `rows[i]` and nothing has to be matched up by hand.
    """
    if not isinstance(errors, dict):
        # A whole-batch failure (e.g. the payload was not a list of objects).
        return [errors] if errors else []
    out = [{} for _ in range(row_count)]
    for index, detail in errors.items():
        try:
            position = int(index)
        except (TypeError, ValueError):
            return [errors]
        if 0 <= position < row_count:
            out[position] = detail
    return out


class ExamRoutineViewSet(viewsets.ModelViewSet):
    queryset = ExamRoutine.objects.select_related('exam', 'class_room', 'section', 'subject', 'invigilator').all()
    serializer_class = ExamRoutineSerializer
    filterset_fields = ['exam', 'class_room', 'section', 'subject', 'exam_date']

    def get_queryset(self):
        qs = super().get_queryset()
        academic_year = self.request.query_params.get('academic_year')
        if academic_year:
            qs = qs.filter(exam__academic_year_id=academic_year)
        elif self.request.academic_year:
            qs = qs.filter(exam__academic_year=self.request.academic_year)
        else:
            qs = qs.none()
        return qs

    @action(detail=False, methods=['post'])
    def bulk_create(self, request):
        """Create many routine rows in one request.

        A row is unique on (exam, class_room, subject, exam_date); duplicates
        are reported per row instead of failing the whole batch. Rows that
        already exist are skipped, valid rows are still saved, so a partially
        correct grid can be submitted without losing the good entries.
        """
        rows = request.data.get('rows')
        if not isinstance(rows, list):
            return Response({'detail': 'rows must be a list'}, status=status.HTTP_400_BAD_REQUEST)
        if not rows:
            return Response({'detail': 'rows is empty'}, status=status.HTTP_400_BAD_REQUEST)

        academic_year_id = request.data.get('academic_year') or getattr(request, 'academic_year', None)
        if not academic_year_id:
            return Response({'detail': 'academic_year is required'}, status=status.HTTP_400_BAD_REQUEST)

        serializer = self.get_serializer(data=rows, many=True)
        if not serializer.is_valid():
            return Response(_per_row_errors(serializer.errors, len(rows)),
                            status=status.HTTP_400_BAD_REQUEST)

        existing = set(
            ExamRoutine.objects.filter(exam__academic_year_id=academic_year_id).values_list(
                'exam_id', 'class_room_id', 'section_id', 'subject_id', 'exam_date'
            )
        )
        seen = set()
        to_create = []
        skipped = []
        duplicates = []
        for index, row in enumerate(serializer.validated_data):
            key = (
                row['exam'].id,
                row['class_room'].id,
                row['section'].id if row.get('section') else None,
                row['subject'].id,
                row['exam_date'],
            )
            if key in existing:
                skipped.append({'row': index, 'reason': 'Already exists in routine'})
            elif key in seen:
                duplicates.append({'row': index, 'reason': 'Duplicate in submitted rows'})
            else:
                seen.add(key)
                to_create.append(row)

        created = []
        if to_create:
            created = ExamRoutine.objects.bulk_create(
                [ExamRoutine(**row) for row in to_create]
            )
        return Response(
            {
                'created': len(created),
                'created_ids': [r.id for r in created],
                'skipped': skipped,
                'duplicates': duplicates,
            },
            status=status.HTTP_201_CREATED,
        )


class ClassRoutineViewSet(viewsets.ModelViewSet):
    queryset = ClassRoutine.objects.select_related('class_room', 'section', 'subject', 'teacher').all()
    serializer_class = ClassRoutineSerializer
    filterset_fields = ['class_room', 'section', 'day', 'subject']

    def get_queryset(self):
        qs = super().get_queryset()
        academic_year = self.request.query_params.get('academic_year')
        if academic_year:
            qs = qs.filter(Q(academic_year_id=academic_year) | Q(academic_year__isnull=True))
        elif self.request.academic_year:
            qs = qs.filter(Q(academic_year=self.request.academic_year) | Q(academic_year__isnull=True))
        day = self.request.query_params.get('day')
        if day:
            qs = qs.filter(day=day)
        return qs

    @action(detail=False, methods=['post'])
    def bulk_create(self, request):
        """Create many weekly class routine rows in one request.

        The database constrains a slot on (academic_year, class_room, day,
        period_number) - section is deliberately not part of it, so two
        sections of one class cannot share the same period. Both that
        database key and the section-aware key are checked here so a batch
        never trips an IntegrityError: clashes are reported per row while the
        remaining rows are still saved.
        """
        rows = request.data.get('rows')
        if not isinstance(rows, list):
            return Response({'detail': 'rows must be a list'}, status=status.HTTP_400_BAD_REQUEST)
        if not rows:
            return Response({'detail': 'rows is empty'}, status=status.HTTP_400_BAD_REQUEST)

        academic_year_id = request.data.get('academic_year') or getattr(request, 'academic_year', None)
        if not academic_year_id:
            return Response(
                {'detail': 'academic_year is required to save a routine'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = self.get_serializer(data=rows, many=True)
        if not serializer.is_valid():
            return Response(_per_row_errors(serializer.errors, len(rows)),
                            status=status.HTTP_400_BAD_REQUEST)

        existing = ClassRoutine.objects.filter(
            Q(academic_year_id=academic_year_id) | Q(academic_year__isnull=True)
        )
        existing_db_keys = set(
            existing.values_list('class_room_id', 'day', 'period_number')
        )
        existing_full_keys = set(
            existing.values_list('class_room_id', 'section_id', 'day', 'period_number')
        )
        seen_db = set()
        seen_full = set()
        to_create = []
        to_create_indexes = []
        skipped = []
        duplicates = []
        for index, row in enumerate(serializer.validated_data):
            if row.get('academic_year') is None:
                row['academic_year_id'] = academic_year_id
            db_key = (row['class_room'].id, row['day'], row['period_number'])
            full_key = (
                row['class_room'].id,
                row['section'].id if row.get('section') else None,
                row['day'],
                row['period_number'],
            )
            if db_key in existing_db_keys or full_key in existing_full_keys:
                skipped.append({'row': index, 'reason': 'Already exists in routine'})
            elif db_key in seen_db or full_key in seen_full:
                duplicates.append({'row': index, 'reason': 'Duplicate in submitted rows'})
            else:
                seen_db.add(db_key)
                seen_full.add(full_key)
                to_create.append(row)
                to_create_indexes.append(index)

        created = []
        if to_create:
            try:
                with transaction.atomic():
                    created = ClassRoutine.objects.bulk_create(
                        [ClassRoutine(**row) for row in to_create]
                    )
            except IntegrityError:
                # Another request wrote the same slot first: fall back to a
                # per-row create so one clash cannot discard the whole batch.
                for index, row in zip(to_create_indexes, to_create):
                    try:
                        with transaction.atomic():
                            obj = ClassRoutine.objects.create(**row)
                    except IntegrityError:
                        duplicates.append({'row': index, 'reason': 'Slot taken by another save'})
                    else:
                        created.append(obj)
        return Response(
            {
                'created': len(created),
                'created_ids': [r.id for r in created],
                'skipped': skipped,
                'duplicates': duplicates,
            },
            status=status.HTTP_201_CREATED,
        )


class CASActivityViewSet(viewsets.ModelViewSet):
    queryset = CASActivity.objects.select_related('exam', 'subject').all()
    serializer_class = CASActivitySerializer
    filterset_fields = ['exam', 'subject', 'activity_type']

    def get_queryset(self):
        qs = super().get_queryset()
        academic_year = self.request.query_params.get('academic_year')
        if academic_year:
            qs = qs.filter(exam__academic_year_id=academic_year)
        elif self.request.academic_year:
            qs = qs.filter(exam__academic_year=self.request.academic_year)
        else:
            qs = qs.none()
        return qs


class CASMarkViewSet(viewsets.ModelViewSet):
    queryset = CASMark.objects.select_related('activity', 'student').all()
    serializer_class = CASMarkSerializer
    filterset_fields = ['activity', 'student', 'activity__exam', 'activity__subject']

    def get_queryset(self):
        qs = super().get_queryset()
        academic_year = self.request.query_params.get('academic_year')
        if academic_year:
            qs = qs.filter(activity__exam__academic_year_id=academic_year)
        elif self.request.academic_year:
            qs = qs.filter(activity__exam__academic_year=self.request.academic_year)
        else:
            qs = qs.none()
        return qs

    @action(detail=False, methods=['post'])
    def bulk_entry(self, request):
        serializer = CASMarkSerializer(data=request.data, many=True)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            items = []
            for data in serializer.validated_data:
                data.pop('created_at', None)
                data.pop('updated_at', None)
                items.append(CASMark(**data))
            CASMark.objects.bulk_create(items, update_conflicts=True, unique_fields=['activity', 'student'], update_fields=['obtained_marks', 'remarks'])
        return Response(CASMarkSerializer(items, many=True).data, status=status.HTTP_201_CREATED)


class LearningEvaluationViewSet(viewsets.ModelViewSet):
    queryset = LearningEvaluation.objects.select_related('student', 'exam', 'subject').all()
    serializer_class = LearningEvaluationSerializer
    filterset_fields = ['exam', 'student', 'subject', 'achievement_level']

    def get_queryset(self):
        qs = super().get_queryset()
        academic_year = self.request.query_params.get('academic_year')
        if academic_year:
            qs = qs.filter(exam__academic_year_id=academic_year)
        elif self.request.academic_year:
            qs = qs.filter(exam__academic_year=self.request.academic_year)
        else:
            qs = qs.none()
        return qs


class DivisionViewSet(viewsets.ModelViewSet):
    queryset = Division.objects.all()
    serializer_class = DivisionSerializer
    search_fields = ['name']

    def get_queryset(self):
        qs = super().get_queryset()
        academic_year = self.request.query_params.get('academic_year')
        if academic_year:
            qs = qs.filter(Q(academic_year_id=academic_year) | Q(academic_year__isnull=True))
        elif self.request.academic_year:
            qs = qs.filter(Q(academic_year=self.request.academic_year) | Q(academic_year__isnull=True))
        return qs


class ExamPlacementViewSet(viewsets.ModelViewSet):
    """Where each student is placed for the examination: hall, seat, exam
    roll/symbol, invigilator and notes, one row per student per session."""
    queryset = ExamPlacement.objects.select_related(
        'student', 'student__current_class', 'student__section',
        'academic_year', 'invigilator',
    ).all()
    serializer_class = ExamPlacementSerializer
    filterset_fields = ['academic_year', 'student', 'hall', 'invigilator']

    def get_queryset(self):
        qs = super().get_queryset()
        academic_year = self.request.query_params.get('academic_year')
        if academic_year:
            qs = qs.filter(academic_year_id=academic_year)
        elif self.request.academic_year:
            qs = qs.filter(academic_year=self.request.academic_year)
        else:
            qs = qs.none()
        class_room = self.request.query_params.get('class_room')
        if class_room:
            qs = qs.filter(student__current_class_id=class_room)
        return qs

    @action(detail=False, methods=['post'])
    def bulk_save(self, request):
        """Upsert a grid of placements in a single request.

        Keyed on (academic_year, student), so the editor can send whatever
        rows it touched without knowing which ones already exist. Sending an
        empty string / null clears that field - which is how a hall or seat
        gets un-assigned.
        """
        rows = request.data.get('rows')
        if not isinstance(rows, list) or not rows:
            return Response({'detail': 'rows must be a non-empty list'},
                            status=status.HTTP_400_BAD_REQUEST)

        from apps.students.models import AcademicYear
        year = None
        if request.data.get('academic_year'):
            year = AcademicYear.objects.filter(id=request.data.get('academic_year')).first()
        else:
            year = getattr(request, 'academic_year', None)
        if not year:
            return Response({'detail': 'academic_year is required'},
                            status=status.HTTP_400_BAD_REQUEST)

        payload = []
        for row in rows:
            if not isinstance(row, dict):
                return Response({'detail': 'each row must be an object'},
                                status=status.HTTP_400_BAD_REQUEST)
            payload.append({**row, 'academic_year': year.id})

        serializer = ExamPlacementSerializer(data=payload, many=True)
        if not serializer.is_valid():
            return Response(_per_row_errors(serializer.errors, len(payload)),
                            status=status.HTTP_400_BAD_REQUEST)

        ids = []
        with transaction.atomic():
            for row in serializer.validated_data:
                student = row.pop('student')
                row.pop('academic_year', None)
                placement, _ = ExamPlacement.objects.update_or_create(
                    academic_year=year,
                    student=student,
                    defaults=row,
                )
                ids.append(placement.id)
        return Response({'saved': len(ids), 'ids': ids}, status=status.HTTP_200_OK)


class MarksLedgerView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        from .ledger_utils import generate_marks_ledger_xlsx

        exam_id = request.data.get('exam_id')
        student_ids = request.data.get('student_ids', [])
        academic_year_id = request.data.get('academic_year_id')
        class_room_id = request.data.get('class_room_id')
        section_id = request.data.get('section_id')

        if not exam_id:
            return Response({'detail': 'exam_id is required.'}, status=status.HTTP_400_BAD_REQUEST)
        if not student_ids:
            return Response({'detail': 'Please select at least one student.'}, status=status.HTTP_400_BAD_REQUEST)
        if not academic_year_id or not class_room_id:
            return Response({'detail': 'academic_year_id and class_room_id are required.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            xlsx_data = generate_marks_ledger_xlsx(
                exam_id=exam_id,
                student_ids=student_ids,
                academic_year_id=academic_year_id,
                class_room_id=class_room_id,
                section_id=section_id,
                user=request.user,
            )
        except ValueError as e:
            return Response({'detail': str(e)}, status=status.HTTP_400_BAD_REQUEST)

        response = HttpResponse(
            xlsx_data,
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
        response['Content-Disposition'] = 'attachment; filename="marks_ledger.xlsx"'
        return response


class MarkDerivationMethodViewSet(viewsets.ModelViewSet):
    from .models import MarkDerivationMethod as _Model
    from .serializers import MarkDerivationMethodSerializer as _Serializer
    queryset = _Model.objects.all()
    serializer_class = _Serializer
    filterset_fields = ['is_active']
    search_fields = ['name', 'formula']


class EvaluationComponentViewSet(viewsets.ModelViewSet):
    from .models import EvaluationComponent as _Model
    from .serializers import EvaluationComponentSerializer as _Serializer
    queryset = _Model.objects.all()
    serializer_class = _Serializer
    filterset_fields = ['is_active']
    search_fields = ['name']


class CASTitleViewSet(viewsets.ModelViewSet):
    from .models import CASTitle as _Model
    from .serializers import CASTitleSerializer as _Serializer
    queryset = _Model.objects.all()
    serializer_class = _Serializer
    search_fields = ['name']


class ResultPublishSettingView(viewsets.ViewSet):
    """One settings row, read and written at the same URL."""
    from .models import ResultPublishSetting as _Model
    from .serializers import ResultPublishSettingSerializer as _Serializer

    def list(self, request):
        return Response(self._Serializer(self._Model.load()).data)

    def _save(self, request):
        ser = self._Serializer(self._Model.load(), data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    update = _save
    partial_update = _save
