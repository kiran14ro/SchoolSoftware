from datetime import date as date_cls
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import viewsets, status
from rest_framework.exceptions import ValidationError
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (CASTerm, CASRubricLevel, LearningIndicator, AssessmentFramework,
                     FrameworkItem, CASBatch, CASAssessment, RemedialAssessment)
from .serializers import (CASTermSerializer, CASRubricLevelSerializer, LearningIndicatorSerializer,
                          AssessmentFrameworkSerializer, FrameworkItemSerializer, CASBatchSerializer,
                          CASAssessmentSerializer, BulkScoreItemSerializer, RemedialAssessmentSerializer)
from .services import (DEFAULT_RUBRIC, summarize_scores, level_for_avg, band_for_avg, to_bs)


def _resolve_year(request, explicit_id=None):
    from apps.students.models import AcademicYear
    if explicit_id:
        return get_object_or_404(AcademicYear, pk=explicit_id)
    ay = getattr(request, 'academic_year', None)
    if ay:
        return ay
    return AcademicYear.objects.filter(is_current=True).first()


def _as_int(value):
    """Query-string id -> int or None ('0' and junk mean 'no filter')."""
    try:
        n = int(value)
        return n if n > 0 else None
    except (TypeError, ValueError):
        return None


def _rubric_levels(academic_year):
    qs = CASRubricLevel.objects.filter(Q(academic_year=academic_year) | Q(academic_year__isnull=True)).order_by('score')
    if qs.exists():
        return list(qs)
    return None


def _ensure_default_rubric(academic_year=None):
    existing = CASRubricLevel.objects.filter(academic_year=academic_year)
    if existing.exists():
        return list(existing)
    created = []
    for row in DEFAULT_RUBRIC:
        obj, _ = CASRubricLevel.objects.get_or_create(
            score=row['score'], academic_year=academic_year,
            defaults={'label': row['label'], 'label_ne': row['label_ne'],
                      'min_avg': row['min_avg'], 'max_avg': row['max_avg'],
                      'color': row['color'], 'description': row['description']})
        created.append(obj)
    return created


def _indicators_for(class_room_id, subject_id, academic_year):
    return list(LearningIndicator.objects.filter(
        class_room_id=class_room_id, subject_id=subject_id, is_active=True
    ).filter(Q(academic_year=academic_year) | Q(academic_year__isnull=True)).order_by('order', 'indicator_code'))


def _effective_scores_map(assessments, remedials_by_original):
    """Return {(student_id, indicator_id, subject_id, term_id): (score, weight, is_remedial)}."""
    out = {}
    for a in assessments:
        key = (a.student_id, a.indicator_id)
        remedial_final = None
        for r in remedials_by_original.get(a.id, []):
            if r.remedial_score is not None:
                remedial_final = r.remedial_score
        score = remedial_final if remedial_final is not None else a.score
        out[key] = (score, float(a.indicator.weight or 1), remedial_final is not None)
    return out


class CASTermViewSet(viewsets.ModelViewSet):
    queryset = CASTerm.objects.select_related('academic_year').all()
    serializer_class = CASTermSerializer
    filterset_fields = ['academic_year', 'status', 'is_current']
    search_fields = ['name', 'code']

    def get_queryset(self):
        qs = super().get_queryset()
        ay = self.request.query_params.get('academic_year')
        if ay:
            qs = qs.filter(academic_year_id=ay)
        elif getattr(self.request, 'academic_year', None):
            qs = qs.filter(academic_year=self.request.academic_year)
        return qs

    @action(detail=False, methods=['post'])
    def seed_demo(self, request):
        """One-click, idempotent CAS demo data for the active session."""
        from .services import seed_cas_data
        ay = _resolve_year(request, request.data.get('academic_year'))
        if not ay:
            return Response({'detail': 'No academic year in context.'},
                            status=status.HTTP_400_BAD_REQUEST)
        return Response(seed_cas_data(ay))


class CASRubricLevelViewSet(viewsets.ModelViewSet):
    queryset = CASRubricLevel.objects.select_related('academic_year').all()
    serializer_class = CASRubricLevelSerializer
    # academic_year is applied in get_queryset() with the global (NULL) fallback.
    # Leaving it in filterset_fields would strip those global rows again.
    filterset_fields = []

    def get_queryset(self):
        qs = super().get_queryset()
        ay = self.request.query_params.get('academic_year')
        if ay:
            qs = qs.filter(Q(academic_year_id=ay) | Q(academic_year__isnull=True))
        elif getattr(self.request, 'academic_year', None):
            qs = qs.filter(Q(academic_year=self.request.academic_year) | Q(academic_year__isnull=True))
        return qs

    @action(detail=False, methods=['post'])
    def seed_defaults(self, request):
        ay = _resolve_year(request, request.data.get('academic_year'))
        levels = _ensure_default_rubric(ay if request.data.get('academic_year') else None)
        # If a specific year was requested but global defaults exist, copy them to the year
        if ay and request.data.get('academic_year'):
            for row in DEFAULT_RUBRIC:
                CASRubricLevel.objects.get_or_create(
                    score=row['score'], academic_year=ay,
                    defaults={'label': row['label'], 'label_ne': row['label_ne'],
                              'min_avg': row['min_avg'], 'max_avg': row['max_avg'],
                              'color': row['color'], 'description': row['description']})
            levels = list(CASRubricLevel.objects.filter(academic_year=ay).order_by('score'))
        return Response(CASRubricLevelSerializer(levels, many=True).data)


class LearningIndicatorViewSet(viewsets.ModelViewSet):
    queryset = LearningIndicator.objects.select_related('class_room', 'subject', 'academic_year').all()
    serializer_class = LearningIndicatorSerializer
    # academic_year handled manually below so global indicators stay visible.
    filterset_fields = ['class_room', 'subject', 'category', 'is_active']
    search_fields = ['indicator_code', 'indicator_name']

    def get_queryset(self):
        qs = super().get_queryset()
        ay = self.request.query_params.get('academic_year')
        if ay:
            qs = qs.filter(Q(academic_year_id=ay) | Q(academic_year__isnull=True))
        elif getattr(self.request, 'academic_year', None):
            qs = qs.filter(Q(academic_year=self.request.academic_year) | Q(academic_year__isnull=True))
        for key in ('class_room', 'subject', 'category', 'is_active'):
            val = self.request.query_params.get(key)
            if val not in (None, ''):
                qs = qs.filter(**{key: val})
        return qs

    @action(detail=False, methods=['post'])
    def copy_template(self, request):
        """Copy active indicators from one class/subject to another (CAS Template reuse)."""
        src_class = request.data.get('from_class_room')
        src_subject = request.data.get('from_subject')
        dst_class = request.data.get('to_class_room')
        dst_subject = request.data.get('to_subject')
        if not all([src_class, src_subject, dst_class, dst_subject]):
            return Response({'detail': 'from_class_room, from_subject, to_class_room, to_subject are required.'},
                            status=status.HTTP_400_BAD_REQUEST)
        ay = _resolve_year(request, request.data.get('academic_year'))
        src = LearningIndicator.objects.filter(class_room_id=src_class, subject_id=src_subject, is_active=True)
        src = src.filter(Q(academic_year=ay) | Q(academic_year__isnull=True))
        created = 0
        with transaction.atomic():
            for ind in src:
                _, was_created = LearningIndicator.objects.get_or_create(
                    class_room_id=dst_class, subject_id=dst_subject,
                    indicator_code=ind.indicator_code, academic_year=ay,
                    defaults={'indicator_name': ind.indicator_name, 'description': ind.description,
                              'category': ind.category, 'weight': ind.weight, 'order': ind.order, 'is_active': True})
                if was_created:
                    created += 1
        return Response({'copied': created})


class AssessmentFrameworkViewSet(viewsets.ModelViewSet):
    queryset = AssessmentFramework.objects.select_related('academic_year', 'class_room', 'subject', 'term').prefetch_related('items__indicator').all()
    serializer_class = AssessmentFrameworkSerializer
    filterset_fields = ['academic_year', 'class_room', 'subject', 'term', 'status']

    def get_queryset(self):
        qs = super().get_queryset()
        ay = self.request.query_params.get('academic_year')
        if ay:
            qs = qs.filter(academic_year_id=ay)
        elif getattr(self.request, 'academic_year', None):
            qs = qs.filter(academic_year=self.request.academic_year)
        return qs

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user if self.request.user.is_authenticated else None)

    @action(detail=True, methods=['post'])
    def generate_items(self, request, pk=None):
        """Auto-link all active indicators of this framework's class+subject into items."""
        fw = self.get_object()
        if fw.status == 'locked':
            return Response({'detail': 'Framework is locked.'}, status=status.HTTP_400_BAD_REQUEST)
        indicators = _indicators_for(fw.class_room_id, fw.subject_id, fw.academic_year)
        created = 0
        with transaction.atomic():
            for idx, ind in enumerate(indicators):
                _, was_created = FrameworkItem.objects.get_or_create(
                    framework=fw, indicator=ind, defaults={'order': idx})
                if was_created:
                    created += 1
        return Response({'linked': created, 'total': len(indicators)})


class CASBatchViewSet(viewsets.ModelViewSet):
    queryset = CASBatch.objects.select_related('academic_year', 'class_room', 'section', 'subject', 'term').all()
    serializer_class = CASBatchSerializer
    filterset_fields = ['academic_year', 'class_room', 'section', 'subject', 'term', 'assessment_type', 'status']

    def get_queryset(self):
        qs = super().get_queryset()
        ay = self.request.query_params.get('academic_year')
        if ay:
            qs = qs.filter(academic_year_id=ay)
        elif getattr(self.request, 'academic_year', None):
            qs = qs.filter(academic_year=self.request.academic_year)
        return qs

    def perform_create(self, serializer):
        obj = serializer.save(teacher=self.request.user if self.request.user.is_authenticated else None)
        if not obj.assessment_date_bs and obj.assessment_date:
            obj.assessment_date_bs = to_bs(obj.assessment_date)
            obj.save(update_fields=['assessment_date_bs'])

    # ---------- Automatic matrix ----------
    @action(detail=False, methods=['get'])
    def matrix(self, request):
        from apps.students.models import Student
        from apps.students.serializers import StudentListSerializer
        class_room_id = request.query_params.get('class_room')
        subject_id = request.query_params.get('subject')
        term_id = request.query_params.get('term')
        if not all([class_room_id, subject_id, term_id]):
            return Response({'detail': 'class_room, subject and term are required.'}, status=status.HTTP_400_BAD_REQUEST)
        ay = _resolve_year(request, request.query_params.get('academic_year'))
        if not ay:
            return Response({'detail': 'No academic year in context.'}, status=status.HTTP_400_BAD_REQUEST)
        section_id = request.query_params.get('section') or None
        assessment_type = request.query_params.get('assessment_type', 'term')
        date_str = request.query_params.get('assessment_date')
        try:
            section_id = int(section_id) if section_id else None
        except ValueError:
            return Response({'detail': 'Invalid section.'}, status=status.HTTP_400_BAD_REQUEST)

        indicators = _indicators_for(class_room_id, subject_id, ay)
        students_qs = Student.objects.filter(academic_year=ay, current_class_id=class_room_id, is_active=True)
        if section_id:
            students_qs = students_qs.filter(section_id=section_id)
        students = list(students_qs.order_by('roll_no', 'admission_no'))

        batch = None
        scores = []
        if date_str:
            batch = CASBatch.objects.filter(
                academic_year=ay, class_room_id=class_room_id, section_id=section_id,
                subject_id=subject_id, term_id=term_id,
                assessment_type=assessment_type, assessment_date=date_str).first()
            if batch:
                scores = list(CASAssessment.objects.filter(batch=batch).values(
                    'id', 'student', 'indicator', 'score', 'remarks'))

        # Ensure a rubric for THIS session instead of creating a second set of
        # global rows (which would show up as duplicate scores in setup).
        _ensure_default_rubric(ay)
        rubric = _rubric_levels(ay)
        return Response({
            'academic_year': ay.id,
            'batch': CASBatchSerializer(batch).data if batch else None,
            'students': StudentListSerializer(students, many=True).data,
            'indicators': LearningIndicatorSerializer(indicators, many=True).data,
            'scores': scores,
            'rubric': CASRubricLevelSerializer(rubric, many=True).data if rubric else [],
        })

    @action(detail=False, methods=['post'])
    def bulk_save(self, request):
        from apps.students.models import Student
        data = request.data
        required = ['class_room', 'subject', 'term']
        if not all(data.get(k) for k in required):
            return Response({'detail': 'class_room, subject and term are required.'}, status=status.HTTP_400_BAD_REQUEST)
        ay = _resolve_year(request, data.get('academic_year'))
        if not ay:
            return Response({'detail': 'No academic year in context.'}, status=status.HTTP_400_BAD_REQUEST)

        section_id = data.get('section') or None
        assessment_type = data.get('assessment_type', 'term')
        date_str = data.get('assessment_date') or str(date_cls.today())
        try:
            parsed_date = date_cls.fromisoformat(date_str) if isinstance(date_str, str) else date_str
        except (ValueError, TypeError):
            return Response({'detail': 'Invalid assessment_date.'}, status=status.HTTP_400_BAD_REQUEST)
        date_bs = data.get('assessment_date_bs') or to_bs(parsed_date)

        scores = data.get('scores', [])
        ser = BulkScoreItemSerializer(data=scores, many=True)
        if not ser.is_valid():
            return Response(ser.errors, status=status.HTTP_400_BAD_REQUEST)

        batch_id = data.get('batch_id')
        with transaction.atomic():
            if batch_id:
                batch = get_object_or_404(CASBatch, pk=batch_id)
                if batch.status in ('approved', 'locked'):
                    return Response({'detail': f'Batch is {batch.status} and cannot be edited.'}, status=status.HTTP_400_BAD_REQUEST)
            else:
                batch, _ = CASBatch.objects.get_or_create(
                    academic_year=ay, class_room_id=data['class_room'], section_id=section_id,
                    subject_id=data['subject'], term_id=data['term'],
                    assessment_type=assessment_type, assessment_date=date_str,
                    defaults={'assessment_date_bs': date_bs,
                              'remarks': data.get('remarks', ''),
                              'teacher': request.user if request.user.is_authenticated else None})
                if batch.status in ('approved', 'locked'):
                    return Response({'detail': f'Batch is {batch.status} and cannot be edited.'}, status=status.HTTP_400_BAD_REQUEST)
                if not batch.assessment_date_bs:
                    batch.assessment_date_bs = date_bs
                    batch.save(update_fields=['assessment_date_bs'])

            indicators = {i.id: i for i in _indicators_for(batch.class_room_id, batch.subject_id, ay)}
            if not indicators:
                return Response({'detail': 'No active learning indicators for this class/subject. Create them in CAS Setup first.'},
                                status=status.HTTP_400_BAD_REQUEST)
            student_ids = {s['student'] for s in ser.validated_data}
            valid_students = set(Student.objects.filter(
                id__in=student_ids, academic_year=ay, current_class_id=batch.class_room_id,
                is_active=True).values_list('id', flat=True))
            if section_id:
                in_section = set(Student.objects.filter(
                    id__in=student_ids, section_id=section_id).values_list('id', flat=True))
                valid_students &= in_section
            invalid = student_ids - valid_students
            if invalid:
                return Response({'detail': f'{len(invalid)} student(s) do not belong to this class/section/session.'},
                                status=status.HTTP_400_BAD_REQUEST)
            for row in ser.validated_data:
                if row['indicator'] not in indicators:
                    return Response({'detail': f"Indicator {row['indicator']} is not part of this class/subject."},
                                    status=status.HTTP_400_BAD_REQUEST)
                CASAssessment.objects.update_or_create(
                    batch=batch, student_id=row['student'], indicator_id=row['indicator'],
                    defaults={'score': row['score'], 'remarks': row.get('remarks', ''),
                              'teacher': request.user if request.user.is_authenticated else None})
            batch.status = 'draft' if batch.status not in ('submitted',) else batch.status
            batch.save(update_fields=['status', 'updated_at'])

        summary = self._batch_summary(batch, ay)
        return Response({'batch': CASBatchSerializer(batch).data, 'summary': summary}, status=status.HTTP_201_CREATED)

    def _batch_summary(self, batch, ay):
        assessments = list(CASAssessment.objects.filter(batch=batch).select_related('indicator'))
        rubric = _rubric_levels(ay)
        by_student = {}
        for a in assessments:
            by_student.setdefault(a.student_id, []).append((a.score, float(a.indicator.weight or 1)))
        out = {}
        for sid, items in by_student.items():
            s = summarize_scores(items)
            lv = level_for_avg(s['average'], rubric) if s['average'] is not None else None
            out[str(sid)] = {'average': s['average'], 'percent': s['percent'],
                             'level': lv['label'] if lv else s['level'], 'count': s['count'],
                             'needs_support': s['needs_support']}
        return out

    def _transition(self, request, pk, to_status, allowed_from):
        batch = self.get_object()
        if batch.status not in allowed_from:
            return Response({'detail': f'Cannot move from {batch.status} to {to_status}.'},
                            status=status.HTTP_400_BAD_REQUEST)
        batch.status = to_status
        if to_status in ('approved', 'locked'):
            batch.verified_by = request.user if request.user.is_authenticated else None
        batch.save()
        return Response(CASBatchSerializer(batch).data)

    @action(detail=True, methods=['post'])
    def submit(self, request, pk=None):
        return self._transition(request, pk, 'submitted', ('draft',))

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        return self._transition(request, pk, 'approved', ('submitted', 'draft'))

    @action(detail=True, methods=['post'])
    def lock(self, request, pk=None):
        return self._transition(request, pk, 'locked', ('approved', 'submitted'))

    @action(detail=True, methods=['post'])
    def unlock(self, request, pk=None):
        return self._transition(request, pk, 'draft', ('locked', 'approved', 'submitted'))


class CASAssessmentViewSet(viewsets.ModelViewSet):
    queryset = CASAssessment.objects.select_related('batch', 'student', 'indicator', 'teacher').all()
    serializer_class = CASAssessmentSerializer
    filterset_fields = ['batch', 'student', 'indicator', 'batch__term', 'batch__subject',
                        'batch__class_room', 'batch__section', 'batch__academic_year']

    @staticmethod
    def _guard_batch(batch):
        if batch and batch.status in ('approved', 'locked'):
            raise ValidationError({'detail': f'Batch is {batch.status} and cannot be edited.'})

    def perform_create(self, serializer):
        self._guard_batch(serializer.validated_data.get('batch'))
        serializer.save(teacher=self.request.user if self.request.user.is_authenticated else None)

    def perform_update(self, serializer):
        self._guard_batch(serializer.instance.batch)
        serializer.save()

    def perform_destroy(self, instance):
        self._guard_batch(instance.batch)
        instance.delete()

    def get_queryset(self):
        qs = super().get_queryset()
        ay = self.request.query_params.get('academic_year') or self.request.query_params.get('batch__academic_year')
        if ay:
            qs = qs.filter(batch__academic_year_id=ay)
        elif getattr(self.request, 'academic_year', None):
            qs = qs.filter(batch__academic_year=self.request.academic_year)
        return qs


class RemedialAssessmentViewSet(viewsets.ModelViewSet):
    queryset = RemedialAssessment.objects.select_related('student', 'subject', 'indicator', 'term', 'academic_year').all()
    serializer_class = RemedialAssessmentSerializer
    filterset_fields = ['student', 'subject', 'indicator', 'term', 'academic_year', 'status']

    def get_queryset(self):
        qs = super().get_queryset()
        ay = self.request.query_params.get('academic_year')
        if ay:
            qs = qs.filter(academic_year_id=ay)
        elif getattr(self.request, 'academic_year', None):
            qs = qs.filter(academic_year=self.request.academic_year)
        needs_only = self.request.query_params.get('needs_support')
        if needs_only:
            qs = qs.filter(remedial_score__isnull=True)
        return qs

    def perform_create(self, serializer):
        obj = serializer.save(teacher=self.request.user if self.request.user.is_authenticated else None)
        if not obj.remedial_date_bs and obj.remedial_date:
            obj.remedial_date_bs = to_bs(obj.remedial_date)
            obj.save(update_fields=['remedial_date_bs'])

    @action(detail=True, methods=['post'])
    def complete(self, request, pk=None):
        remedial = self.get_object()
        score = _as_int(request.data.get('remedial_score'))
        if score is None or score < 1 or score > 4:
            return Response({'detail': 'remedial_score (1-4) is required.'}, status=status.HTTP_400_BAD_REQUEST)
        remedial.remedial_score = score
        if request.data.get('remedial_date'):
            remedial.remedial_date = request.data['remedial_date']
            remedial.remedial_date_bs = request.data.get('remedial_date_bs') or to_bs(remedial.remedial_date)
        if request.data.get('remarks') is not None:
            remedial.remarks = request.data['remarks']
        if request.data.get('activity') is not None:
            remedial.activity = request.data['activity']
        remedial.status = 'completed'
        remedial.save()
        return Response(RemedialAssessmentSerializer(remedial).data)

    @action(detail=False, methods=['post'])
    def auto_detect(self, request):
        """Create 'planned' remedial rows for every score==1 without a completed remedial."""
        ay = _resolve_year(request, request.data.get('academic_year'))
        term_id = request.data.get('term')
        subject_id = request.data.get('subject')
        qs = CASAssessment.objects.select_related('indicator', 'batch').filter(batch__academic_year=ay)
        if term_id:
            qs = qs.filter(batch__term_id=term_id)
        if subject_id:
            qs = qs.filter(batch__subject_id=subject_id)
        qs = qs.filter(score=1)
        created = 0
        with transaction.atomic():
            for a in qs:
                exists = RemedialAssessment.objects.filter(
                    student=a.student, indicator=a.indicator, term=a.batch.term,
                    academic_year=ay, status='completed',
                    remedial_score__gte=2).exists()
                if exists:
                    continue
                _, was_created = RemedialAssessment.objects.get_or_create(
                    student=a.student, indicator=a.indicator, term=a.batch.term, academic_year=ay,
                    subject=a.batch.subject, original_assessment=a,
                    defaults={'original_score': a.score, 'activity': '', 'status': 'planned'})
                if was_created:
                    created += 1
        return Response({'detected': created})


def _collect_progress(academic_year, student_id=None, class_room_id=None, section_id=None, term_id=None, subject_id=None):
    from apps.students.models import Student
    student_id = _as_int(student_id)
    class_room_id = _as_int(class_room_id)
    section_id = _as_int(section_id)
    term_id = _as_int(term_id)
    subject_id = _as_int(subject_id)
    students_qs = Student.objects.filter(academic_year=academic_year, is_active=True)
    if student_id:
        students_qs = students_qs.filter(id=student_id)
    if class_room_id:
        students_qs = students_qs.filter(current_class_id=class_room_id)
    if section_id:
        students_qs = students_qs.filter(section_id=section_id)
    students = list(students_qs.order_by('roll_no', 'admission_no'))
    if not students:
        return [], academic_year

    aq = CASAssessment.objects.filter(batch__academic_year=academic_year, student__in=students).select_related(
        'indicator', 'batch', 'batch__subject', 'batch__term')
    if term_id:
        aq = aq.filter(batch__term_id=term_id)
    if subject_id:
        aq = aq.filter(batch__subject_id=subject_id)
    assessments = list(aq)

    remedials_qs = RemedialAssessment.objects.filter(academic_year=academic_year, student__in=students)
    if term_id:
        remedials_qs = remedials_qs.filter(term_id=term_id)
    if subject_id:
        remedials_qs = remedials_qs.filter(subject_id=subject_id)
    remedials = list(remedials_qs)
    remed_by_original = {}
    for r in remedials:
        if r.original_assessment_id:
            remed_by_original.setdefault(r.original_assessment_id, []).append(r)

    rubric = _rubric_levels(academic_year)
    # per student -> per subject -> items
    per_student = {s.id: {} for s in students}
    for a in assessments:
        remedial_final = None
        for r in remed_by_original.get(a.id, []):
            if r.remedial_score is not None:
                remedial_final = r.remedial_score
        score = remedial_final if remedial_final is not None else a.score
        per_student[a.student_id].setdefault(a.batch.subject_id, {
            'subject_id': a.batch.subject_id,
            'subject_name': a.batch.subject.name,
            'items': [], 'remedial_used': False})
        per_student[a.student_id][a.batch.subject_id]['items'].append((score, float(a.indicator.weight or 1)))
        if remedial_final is not None:
            per_student[a.student_id][a.batch.subject_id]['remedial_used'] = True

    result = []
    for s in students:
        subjects = []
        overall_items = []
        for subj_id, payload in per_student.get(s.id, {}).items():
            summ = summarize_scores(payload['items'])
            lv = level_for_avg(summ['average'], rubric) if summ['average'] is not None else None
            # expand overall with raw items (approx: weight by count)
            overall_items.extend(payload['items'])
            subjects.append({
                'subject_id': subj_id, 'subject_name': payload['subject_name'],
                'average': summ['average'], 'percent': summ['percent'],
                'level': lv['label'] if lv else summ['level'],
                'level_ne': lv.get('label_ne', '') if lv else summ.get('level_ne', ''),
                'count': summ['count'], 'needs_support': summ['needs_support'],
                'remedial_used': payload['remedial_used'],
            })
        overall = summarize_scores(overall_items)
        olv = level_for_avg(overall['average'], rubric) if overall['average'] is not None else None
        result.append({
            'student_id': s.id,
            'admission_no': s.admission_no,
            'full_name': s.full_name,
            'roll_no': s.roll_no,
            'band': band_for_avg(overall['average']),
            'overall': {'average': overall['average'], 'percent': overall['percent'],
                        'level': olv['label'] if olv else overall['level'],
                        'level_ne': olv.get('label_ne', '') if olv else overall.get('level_ne', ''),
                        'count': overall['count'], 'needs_support': overall['needs_support']},
            'subjects': sorted(subjects, key=lambda x: x['subject_name']),
        })
    return result, academic_year


class CASDashboardView(APIView):
    def get(self, request):
        ay = _resolve_year(request, request.query_params.get('academic_year'))
        if not ay:
            return Response({'detail': 'No academic year in context.'}, status=status.HTTP_400_BAD_REQUEST)
        class_room_id = request.query_params.get('class_room')
        term_id = request.query_params.get('term')
        subject_id = request.query_params.get('subject')
        section_id = request.query_params.get('section')

        rows, _ = _collect_progress(ay, class_room_id=class_room_id, section_id=section_id,
                                    term_id=term_id, subject_id=subject_id)
        bands = {'excellent': 0, 'good': 0, 'attention': 0, 'remedial': 0, 'pending': 0}
        needs = []
        for r in rows:
            bands[r['band']] = bands.get(r['band'], 0) + 1
            if r['band'] in ('attention', 'remedial'):
                weak = [s['subject_name'] for s in r['subjects'] if s['needs_support']]
                needs.append({'student_id': r['student_id'], 'full_name': r['full_name'],
                              'roll_no': r['roll_no'], 'band': r['band'],
                              'average': r['overall']['average'], 'level': r['overall']['level'],
                              'weak_subjects': weak})
        needs.sort(key=lambda x: (x['average'] is None, x['average'] or 0))
        rubric = _rubric_levels(ay)
        return Response({
            'academic_year': ay.id,
            'counts': {'total': len(rows), **bands},
            'needs_attention': needs[:50],
            'rubric': CASRubricLevelSerializer(rubric, many=True).data if rubric else [],
        })


class CASProgressView(APIView):
    """Single-student CAS progress (parent/teacher view). Attendance shown read-only, never converted to marks."""

    def get(self, request):
        student_id = _as_int(request.query_params.get('student'))
        if not student_id:
            return Response({'detail': 'student is required.'}, status=status.HTTP_400_BAD_REQUEST)
        ay = _resolve_year(request, request.query_params.get('academic_year'))
        if not ay:
            return Response({'detail': 'No academic year in context.'}, status=status.HTTP_400_BAD_REQUEST)
        rows, _ = _collect_progress(ay, student_id=student_id,
                                    term_id=request.query_params.get('term'),
                                    subject_id=request.query_params.get('subject'))
        if not rows:
            return Response({'detail': 'No CAS data for this student.'}, status=status.HTTP_404_NOT_FOUND)
        row = rows[0]
        # Attendance snapshot (display only)
        attendance = None
        try:
            from apps.attendance.models import AttendanceSummary
            att = AttendanceSummary.objects.filter(student_id=student_id).order_by('-id').first()
            if att:
                total = att.total_days or 0
                present = att.present_days or 0
                attendance = {'total_days': total, 'present_days': present,
                              'absent_days': max(total - present, 0),
                              'pct': round((present / total) * 100, 1) if total else 0}
        except Exception:
            attendance = None
        remedials = RemedialAssessmentSerializer(
            RemedialAssessment.objects.filter(student_id=student_id, academic_year=ay).select_related(
                'indicator', 'subject', 'term')[:50], many=True).data
        return Response({**row, 'attendance': attendance, 'remedials': remedials})


class CASClassReportView(APIView):
    def get(self, request):
        class_room_id = request.query_params.get('class_room')
        if not class_room_id:
            return Response({'detail': 'class_room is required.'}, status=status.HTTP_400_BAD_REQUEST)
        ay = _resolve_year(request, request.query_params.get('academic_year'))
        if not ay:
            return Response({'detail': 'No academic year in context.'}, status=status.HTTP_400_BAD_REQUEST)
        rows, _ = _collect_progress(ay, class_room_id=class_room_id,
                                    section_id=request.query_params.get('section'),
                                    term_id=request.query_params.get('term'),
                                    subject_id=request.query_params.get('subject'))
        # rank by overall average
        ranked = sorted([r for r in rows if r['overall']['average'] is not None],
                        key=lambda x: x['overall']['average'], reverse=True)
        rank_map = {r['student_id']: i + 1 for i, r in enumerate(ranked)}
        for r in rows:
            r['rank'] = rank_map.get(r['student_id'])
        passed = sum(1 for r in rows if r['band'] in ('excellent', 'good'))
        return Response({
            'academic_year': ay.id, 'total': len(rows),
            'passed': passed,
            'pass_rate': round((passed / len(rows)) * 100, 1) if rows else 0,
            'students': rows,
        })
