from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from django.db import transaction, models, IntegrityError
from django.db.models import Count, Q
from django.db.models.functions import Cast
from django.utils import timezone
from decimal import Decimal
from .utils import generate_next_admission_no
from .models import (AcademicYear, ClassRoom, Section, Student, StudentType,
                     StudentBatch, StudentGroup, StudentSubtype, StudentCaste,
                     StudentHobby, GuardianRelation, GuardianGroup,
                     Faculty, Level, Program, DocumentName,
                     Guardian, StudentDocument, StudentMedical,
                     StudentHistory, StudentPromotion, StudentAcademicRecord, TeacherSubject,
                     Scholarship, AdmissionApplication, ClassSubjectMapping)
from .serializers import (AcademicYearSerializer, ClassRoomSerializer,
                           SectionSerializer, StudentSerializer, StudentListSerializer,
                           StudentDetailSerializer,
                           StudentTypeSerializer, StudentBatchSerializer,
                           StudentGroupSerializer, StudentSubtypeSerializer,
                           StudentCasteSerializer, StudentHobbySerializer,
                           GuardianRelationSerializer, GuardianGroupSerializer,
                           FacultySerializer, LevelSerializer, ProgramSerializer,
                           DocumentNameSerializer,
                           GuardianSerializer, StudentDocumentSerializer,
                           StudentMedicalSerializer, StudentHistorySerializer,
                           StudentPromotionSerializer, TeacherSubjectSerializer,
                           ScholarshipSerializer, AdmissionApplicationSerializer,
                           ClassSubjectMappingSerializer)


def portal_student_ids(user):
    """The pupil row(s) behind a portal login, or None for staff.

    A signed-in pupil may read only their own record, a parent only their own
    children. Staff and every other role get None so their queries stay wide.
    The role map now lets STUDENT/PARENT into this module, so each queryset
    below narrows itself instead of trusting the coarse module map.
    """
    role = getattr(user, 'role', '')
    if role == 'STUDENT':
        return list(Student.objects.filter(user=user).values_list('id', flat=True))
    if role == 'PARENT':
        phone = (user.phone or '').strip()
        if not phone:
            return []
        return list(
            Student.objects.filter(guardian_phone=phone).values_list('id', flat=True)
        )
    return None


class AcademicYearViewSet(viewsets.ModelViewSet):
    queryset = AcademicYear.objects.all()
    serializer_class = AcademicYearSerializer
    filterset_fields = ['is_current']
    search_fields = ['name']
    # Marking a session current triggers the data sync automatically in the
    # AcademicYear model signals (apps/students/models.py), so every entry point
    # - API, Django admin, scripts - behaves the same way.

    @action(detail=True, methods=['post'], url_path='carry-forward')
    def carry_forward(self, request, pk=None):
        """Copy fee/CAS/payroll/transport setup from the previous session.

        Exposed so the Academic Setup screen can repair a session that was
        created before the automatic roll-over existed (or after somebody
        deleted a setup row). Safe to call repeatedly.
        """
        from apps.school.session_rollover import previous_session, rollover_session

        if getattr(request.user, 'role', None) not in ('ADMIN', 'ACCOUNTANT'):
            raise PermissionDenied('Only admins/accountants can copy session setup data.')

        target = self.get_object()
        source_id = request.data.get('from_academic_year')
        if source_id:
            source = AcademicYear.objects.filter(pk=source_id).first()
        else:
            source = previous_session(target)
        if source is None:
            return Response({'detail': 'No earlier session to copy from.'}, status=400)
        summary = rollover_session(source, target)
        total = sum(summary.values())
        return Response({
            'from': source.name,
            'to': target.name,
            'created': summary,
            'total': total,
        })


class ClassRoomViewSet(viewsets.ModelViewSet):
    queryset = ClassRoom.objects.all()
    serializer_class = ClassRoomSerializer
    search_fields = ['name']


class SectionViewSet(viewsets.ModelViewSet):
    queryset = Section.objects.prefetch_related('class_rooms').all()
    serializer_class = SectionSerializer
    filterset_fields = ['class_rooms']


class StudentViewSet(viewsets.ModelViewSet):
    queryset = Student.objects.select_related('current_class', 'section', 'academic_year',
                                               'student_type', 'batch', 'group').prefetch_related(
                                                   'guardians', 'documents').all()
    filterset_fields = ['current_class', 'section', 'academic_year', 'is_active', 'gender',
                        'student_type', 'batch', 'group', 'is_scholarship', 'is_bus_holder',
                        'is_hosteler']
    search_fields = ['admission_no', 'roll_no', 'first_name', 'middle_name', 'last_name',
                     'father_name', 'father_phone', 'mother_name', 'phone', 'emis_code']
    ordering_fields = ['admission_no', 'roll_no', 'first_name', 'created_at', 'date_of_birth']

    def get_queryset(self):
        qs = super().get_queryset()
        ids = portal_student_ids(self.request.user)
        if ids is not None:
            # A pupil/parent: own rows only, and never pushed into "current
            # year" - their own session decides, not the school-wide default.
            return qs.filter(id__in=ids)
        academic_year = self.request.query_params.get('academic_year')
        if academic_year:
            qs = qs.filter(academic_year_id=academic_year)
        elif self.request.academic_year:
            qs = qs.filter(academic_year=self.request.academic_year)
        else:
            qs = qs.all()
        # Default to roll-number order everywhere so every student list loads
        # 1, 2, 3 … unless the caller explicitly asks for another ordering.
        # roll_no is TEXT, so a plain order_by("roll_no") gives 1, 10, 11, 2.
        # Sort on a numeric cast, with non-numeric rolls pushed to the end.
        if not self.request.query_params.get('ordering'):
            numeric_roll = models.Case(
                models.When(roll_no__regex=r'^\d+$', then=Cast('roll_no', models.IntegerField())),
                default=models.Value(999999),
                output_field=models.IntegerField(),
            )
            qs = qs.annotate(numeric_roll=numeric_roll).order_by(
                'academic_year', 'current_class', 'numeric_roll', 'roll_no', 'admission_no'
            )
        return qs

    @action(detail=False, methods=['post'])
    def renumber_rolls(self, request):
        """Renumber roll numbers to 1..n inside each class of a session.

        Ordering follows the existing numeric roll, then admission number.
        Setup data is untouched; only Student.roll_no is rewritten.
        """
        academic_year = request.data.get('academic_year')
        class_room = request.data.get('class_room')
        if not academic_year:
            return Response({'detail': 'academic_year is required.'}, status=status.HTTP_400_BAD_REQUEST)
        year = AcademicYear.objects.filter(id=academic_year).first()
        if not year:
            return Response({'detail': 'Academic year not found.'}, status=status.HTTP_404_NOT_FOUND)

        qs = Student.objects.filter(is_active=True, academic_year=year, current_class__isnull=False)
        if class_room:
            qs = qs.filter(current_class_id=class_room)

        def roll_key(student):
            raw = str(student.roll_no or '').strip()
            try:
                return (0, int(float(raw)))
            except (TypeError, ValueError):
                return (1, 0)

        changed = 0
        groups = {}
        with transaction.atomic():
            for student in qs.select_related('current_class'):
                groups.setdefault(student.current_class_id, []).append(student)
            for students in groups.values():
                students.sort(key=lambda s: (roll_key(s), str(s.admission_no or ''), s.id))
                for index, student in enumerate(students, start=1):
                    new_roll = str(index)
                    if student.roll_no != new_roll:
                        student.roll_no = new_roll
                        student.save(update_fields=['roll_no'])
                        changed += 1

        return Response({
            'detail': f'Roll numbers renumbered for {year.name}.',
            'renumbered': changed,
            'classes': len(groups),
        })

    def get_serializer_class(self):
        if self.action == 'list':
            return StudentListSerializer
        if self.action == 'retrieve':
            return StudentDetailSerializer
        return StudentSerializer

    @action(detail=False, methods=['get'])
    def next_admission_no(self, request):
        """
        The number the next student will get.

        Read-only: the form shows it so staff can see what they are about to
        save, but the value is a preview. The number is generated again inside the
        serializer at save time, so this is for display only and never the source
        of truth.
        """
        return Response({'admission_no': generate_next_admission_no()})

    @action(detail=False, methods=['get'], url_path='facilities')
    def facilities(self, request):
        """
        Every student's facility enrolment for one session, and the counts for it.

        The overview screen. Deliberately enrolment-only: resolving a fare or a
        hostel bill costs a handful of queries per student, which is fine for the
        one student on the profile tab and ruinous for a whole roll. The money is
        shown there, and on the screens that bill it.
        """
        from .facilities import facilities_overview

        year = self._year_from_request(request)
        if year is None:
            return Response({'detail': 'A valid academic_year is required.'},
                            status=status.HTTP_400_BAD_REQUEST)

        class_room = request.query_params.get('class_room') or ''
        search = (request.query_params.get('search') or '').strip()
        data = facilities_overview(
            academic_year=year, class_room=class_room, search=search)
        data['academic_year'] = {'id': year.id, 'name': year.name}
        return Response(data)

    @action(detail=True, methods=['get'], url_path='facilities')
    def facilities_detail(self, request, pk=None):
        """One student's facilities, with what each one actually costs.

        The profile tab. Only here is the money resolved, because there is one
        student: the figures come from the fee engine's own resolvers, so this page
        and the student's bill cannot tell different stories.
        """
        from .facilities import facilities_for_student

        student = self.get_object()
        year = self._year_from_request(request) or student.academic_year
        return Response(facilities_for_student(student, year))

    def _year_from_request(self, request):
        """The session asked for, falling back to the one the middleware resolved."""
        year_id = request.query_params.get('academic_year')
        if year_id:
            # A non-numeric id used to raise ValueError -> HTTP 500.
            try:
                return AcademicYear.objects.filter(id=int(year_id)).first()
            except (TypeError, ValueError):
                return None
        return getattr(request, 'academic_year', None)

    @staticmethod
    def _require_admin(request):
        # These actions delete entire rosters — never let an ordinary
        # authenticated account (student, parent, teacher) call them.
        if getattr(request.user, 'role', None) != 'ADMIN':
            raise PermissionDenied('Only an administrator may perform this action.')

    @action(detail=False, methods=['post'])
    def bulk_delete(self, request):
        self._require_admin(request)
        ids = request.data.get('ids', [])
        if not ids:
            return Response({'detail': 'No student IDs provided'}, status=status.HTTP_400_BAD_REQUEST)
        deleted_count, _ = Student.objects.filter(id__in=ids).delete()
        return Response({'deleted': deleted_count, 'message': f'{deleted_count} students deleted'})

    @action(detail=False, methods=['post'])
    def cleanup_per_class(self, request):
        self._require_admin(request)
        keep_per_class = request.data.get('keep', 5)
        deleted_total = 0
        classes = ClassRoom.objects.all()
        for cls in classes:
            students = Student.objects.filter(current_class=cls).order_by('id')
            if students.count() > keep_per_class:
                ids_to_delete = list(students.values_list('id', flat=True)[keep_per_class:])
                deleted, _ = Student.objects.filter(id__in=ids_to_delete).delete()
                deleted_total += deleted
        return Response({'deleted': deleted_total, 'message': f'{deleted_total} students deleted (kept {keep_per_class} per class)'})

    @action(detail=False, methods=['post'], parser_classes=[MultiPartParser, FormParser])
    def import_excel(self, request):
        """Bulk-create students from an .xlsx sheet, one row at a time.

        Each row gets its own transaction, so a bad row never takes the
        sheet down with it: the good rows land and the failures come back
        with their row numbers. `validate_only` runs every check and saves
        nothing - the dialog calls that first so the clerk sees what would
        fail before anything is written.
        """
        file = request.FILES.get('file')
        if not file:
            return Response({'detail': 'No file uploaded.'},
                            status=status.HTTP_400_BAD_REQUEST)

        year = None
        year_ref = request.data.get('academic_year') or request.query_params.get('academic_year')
        if year_ref:
            try:
                year = AcademicYear.objects.get(id=year_ref)
            except (AcademicYear.DoesNotExist, ValueError, TypeError):
                year = None
        year = year or getattr(request, 'academic_year', None)
        if year is None:
            return Response({'detail': 'Pick an academic session before importing.'},
                            status=status.HTTP_400_BAD_REQUEST)

        flag = request.data.get('validate_only') or request.query_params.get('validate_only') or ''
        validate_only = str(flag).lower() in {'1', 'true', 'yes'}
        upd = request.data.get('update_existing') or request.query_params.get('update_existing') or ''
        update_existing = str(upd).lower() in {'1', 'true', 'yes'}

        from .excel_import import ImportFormatError, import_students
        try:
            result = import_students(file, year, validate_only=validate_only,
                                     update_existing=update_existing)
        except ImportFormatError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(result)

    @action(detail=False, methods=['get'])
    def import_template(self, request):
        """A blank .xlsx with every header the import understands, plus a
        sheet explaining the formats - so the sheet can be prepared without
        guessing which columns the importer reads."""
        from io import BytesIO

        from django.http import HttpResponse

        from .excel_import import build_template

        buffer = BytesIO()
        build_template().save(buffer)
        response = HttpResponse(
            buffer.getvalue(),
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
        response['Content-Disposition'] = 'attachment; filename="student_import_template.xlsx"'
        return response

    @action(detail=False, methods=['get'])
    def per_class_stats(self, request):
        academic_year = request.query_params.get('academic_year')
        qs = Student.objects.filter(is_active=True)
        if academic_year:
            try:
                qs = qs.filter(academic_year_id=int(academic_year))
            except (TypeError, ValueError):
                return Response({'detail': 'Invalid academic_year'}, status=status.HTTP_400_BAD_REQUEST)
        elif request.academic_year:
            qs = qs.filter(academic_year=request.academic_year)
        rows = qs.values('current_class__id', 'current_class__name').annotate(
            total=Count('id'),
            male=Count('id', filter=Q(gender='M')),
            female=Count('id', filter=Q(gender='F')),
        ).order_by('current_class__name')
        result = []
        for r in rows:
            result.append({
                'class_id': r['current_class__id'],
                'class_name': r['current_class__name'] or 'Unassigned',
                'total': r['total'],
                'male': r['male'],
                'female': r['female'],
            })
        return Response(result)


class StudentTypeViewSet(viewsets.ModelViewSet):
    queryset = StudentType.objects.all()
    serializer_class = StudentTypeSerializer
    search_fields = ['name']


class StudentBatchViewSet(viewsets.ModelViewSet):
    queryset = StudentBatch.objects.all()
    serializer_class = StudentBatchSerializer
    search_fields = ['name']


class StudentGroupViewSet(viewsets.ModelViewSet):
    queryset = StudentGroup.objects.all()
    serializer_class = StudentGroupSerializer
    search_fields = ['name']


class StudentSubtypeViewSet(viewsets.ModelViewSet):
    queryset = StudentSubtype.objects.all()
    serializer_class = StudentSubtypeSerializer
    search_fields = ['name']


class StudentCasteViewSet(viewsets.ModelViewSet):
    queryset = StudentCaste.objects.all()
    serializer_class = StudentCasteSerializer
    search_fields = ['name']


class StudentHobbyViewSet(viewsets.ModelViewSet):
    queryset = StudentHobby.objects.all()
    serializer_class = StudentHobbySerializer
    search_fields = ['name']


class GuardianRelationViewSet(viewsets.ModelViewSet):
    queryset = GuardianRelation.objects.all()
    serializer_class = GuardianRelationSerializer
    search_fields = ['name']


class GuardianGroupViewSet(viewsets.ModelViewSet):
    queryset = GuardianGroup.objects.all()
    serializer_class = GuardianGroupSerializer
    search_fields = ['name']


class FacultyViewSet(viewsets.ModelViewSet):
    queryset = Faculty.objects.all()
    serializer_class = FacultySerializer
    search_fields = ['name']


class LevelViewSet(viewsets.ModelViewSet):
    queryset = Level.objects.all()
    serializer_class = LevelSerializer
    search_fields = ['name']


class ProgramViewSet(viewsets.ModelViewSet):
    queryset = Program.objects.all()
    serializer_class = ProgramSerializer
    search_fields = ['name']


class DocumentNameViewSet(viewsets.ModelViewSet):
    queryset = DocumentName.objects.all()
    serializer_class = DocumentNameSerializer
    search_fields = ['name']


class GuardianViewSet(viewsets.ModelViewSet):
    queryset = Guardian.objects.select_related('student').all()
    serializer_class = GuardianSerializer
    filterset_fields = ['student', 'is_primary', 'relation']
    search_fields = ['name', 'phone']

    def get_queryset(self):
        qs = super().get_queryset()
        ids = portal_student_ids(self.request.user)
        return qs.filter(student_id__in=ids) if ids is not None else qs


class StudentDocumentViewSet(viewsets.ModelViewSet):
    queryset = StudentDocument.objects.select_related('student').all()
    serializer_class = StudentDocumentSerializer
    filterset_fields = ['student', 'document_type', 'verified']

    def get_queryset(self):
        qs = super().get_queryset()
        ids = portal_student_ids(self.request.user)
        return qs.filter(student_id__in=ids) if ids is not None else qs


class StudentMedicalViewSet(viewsets.ModelViewSet):
    queryset = StudentMedical.objects.select_related('student').all()
    serializer_class = StudentMedicalSerializer
    filterset_fields = ['student']

    def get_queryset(self):
        qs = super().get_queryset()
        ids = portal_student_ids(self.request.user)
        return qs.filter(student_id__in=ids) if ids is not None else qs


class StudentHistoryViewSet(viewsets.ModelViewSet):
    queryset = StudentHistory.objects.select_related('student', 'created_by').all()
    serializer_class = StudentHistorySerializer
    filterset_fields = ['student', 'event_type']
    ordering_fields = ['-reference_date']

    def get_queryset(self):
        qs = super().get_queryset()
        ids = portal_student_ids(self.request.user)
        return qs.filter(student_id__in=ids) if ids is not None else qs

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class StudentPromotionViewSet(viewsets.ModelViewSet):
    queryset = StudentPromotion.objects.select_related(
        'student', 'from_class', 'to_class', 'from_section', 'to_section',
        'from_academic_year', 'to_academic_year').all()
    serializer_class = StudentPromotionSerializer
    filterset_fields = ['student', 'from_class', 'to_class', 'result', 'from_academic_year', 'to_academic_year']
    ordering_fields = ['-promoted_date']

    def get_queryset(self):
        qs = super().get_queryset()
        ids = portal_student_ids(self.request.user)
        return qs.filter(student_id__in=ids) if ids is not None else qs

    @staticmethod
    def _require_promotion_role(request):
        # The wizard is visible to admin/accountant only; enforce it here too,
        # not just in the React route.
        if getattr(request.user, 'role', None) not in ('ADMIN', 'ACCOUNTANT'):
            raise PermissionDenied('Only an administrator or accountant may promote students.')

    @staticmethod
    def _year_id(raw):
        try:
            return int(raw)
        except (TypeError, ValueError):
            return None

    def perform_create(self, serializer):
        serializer.save(promoted_by=self.request.user)

    @action(detail=False, methods=['get'])
    def wizard_preview(self, request):
        self._require_promotion_role(request)
        from_academic_year_id = self._year_id(request.query_params.get('from_academic_year'))
        to_academic_year_id = self._year_id(request.query_params.get('to_academic_year'))
        raw_class_id = request.query_params.get('from_class')
        try:
            from_class_id = int(raw_class_id) if raw_class_id else None
        except (TypeError, ValueError):
            from_class_id = None

        students = Student.objects.filter(
            is_active=True,
        ).select_related('current_class', 'section', 'academic_year')

        if from_academic_year_id:
            students = students.filter(academic_year_id=from_academic_year_id)
        elif not from_academic_year_id:
            current_year = AcademicYear.objects.filter(is_current=True).first()
            if current_year:
                students = students.filter(academic_year=current_year)

        if from_class_id:
            students = students.filter(current_class_id=from_class_id)

        classrooms = ClassRoom.objects.order_by('order', 'name')
        sections = Section.objects.order_by('name')
        class_map = {c.id: c for c in classrooms}
        class_order = [c.id for c in classrooms]

        # A repeat run must not silently create a second promotion and a second
        # set of invoices / carry-forward dues for the same transition.
        promotion_filter = {'from_academic_year_id': from_academic_year_id} if from_academic_year_id else {
            'from_academic_year_id': AcademicYear.objects.filter(is_current=True).values_list('id', flat=True).first()
        }
        if to_academic_year_id:
            promotion_filter['to_academic_year_id'] = to_academic_year_id
        promoted_student_ids = set(
            StudentPromotion.objects.filter(
                student__in=students, **promotion_filter
            ).values_list('student_id', flat=True)
        ) if students else set()

        results = []
        for s in students:
            current_idx = class_order.index(s.current_class_id) if s.current_class_id in class_order else -1
            next_class_id = class_order[current_idx + 1] if current_idx >= 0 and current_idx < len(class_order) - 1 else None

            results.append({
                'id': s.id,
                'admission_no': s.admission_no,
                'full_name': s.full_name,
                'current_class_id': s.current_class_id,
                'current_class_name': s.current_class.name if s.current_class else '',
                'section_id': s.section_id,
                'section_name': s.section.name if s.section else '',
                'roll_no': s.roll_no,
                'suggested_class_id': next_class_id,
                'suggested_class_name': class_map[next_class_id].name if next_class_id and next_class_id in class_map else 'Graduated',
                'suggested_result': 'promoted' if next_class_id else 'graduated',
                'already_promoted': s.id in promoted_student_ids,
            })

        return Response({
            'students': results,
            'classrooms': [{'id': c.id, 'name': c.name} for c in classrooms],
            'sections': [{'id': s.id, 'name': s.name} for s in sections],
            'total_students': len(results),
        })

    @action(detail=False, methods=['post'])
    def start_new_year(self, request):
        self._require_promotion_role(request)
        from_academic_year_id = self._year_id(request.data.get('from_academic_year_id'))
        to_academic_year_id = self._year_id(request.data.get('to_academic_year_id'))
        promotions_data = request.data.get('promotions', [])

        if not from_academic_year_id or not to_academic_year_id:
            return Response({'error': 'from_academic_year_id and to_academic_year_id are required'}, status=400)

        if not promotions_data:
            return Response({'error': 'promotions list is required'}, status=400)

        try:
            from_year = AcademicYear.objects.get(id=from_academic_year_id)
            to_year = AcademicYear.objects.get(id=to_academic_year_id)
        except AcademicYear.DoesNotExist:
            return Response({'error': 'Invalid academic year'}, status=400)

        if from_year.id == to_year.id:
            return Response({'error': 'Source and target academic years must be different'}, status=400)
        if from_year.start_date and to_year.start_date and to_year.start_date <= from_year.start_date:
            return Response({'error': 'Target academic year must be after the source academic year'}, status=400)

        created_count = 0
        updated_count = 0
        carry_forward_count = 0
        invoices_generated = 0
        scholarships_copied = 0
        transport_copied = 0
        hostel_copied = 0
        skipped_already_promoted = 0
        skipped_not_in_source = 0
        skipped_invalid = 0
        session_advanced = False
        errors = []
        valid_results = {'promoted', 'repeated', 'graduated', 'transferred', 'dropped'}
        class_order = list(ClassRoom.objects.order_by('order', 'name').values_list('id', flat=True))

        def as_int(value):
            try:
                return int(value) if value not in (None, '') else None
            except (TypeError, ValueError):
                return None

        from apps.fees.models import (Invoice, InvoiceItem, FeeStructure, CarryForwardDue,
                                       NEPAL_MONTHS as FEE_MONTHS)
        from apps.fees.services import next_invoice_no
        from apps.school.models import SchoolProfile
        from apps.students.models import Scholarship, StudentHistory
        from apps.transport.models import TransportAllocation
        from apps.hostel.models import HostelAllocation
        from decimal import Decimal
        import datetime

        school_settings = SchoolProfile.objects.first()
        carry_forward_enabled = school_settings.carry_forward_dues if school_settings else False

        promoted_student_ids = []

        with transaction.atomic():
            seen_student_ids = set()
            for item in promotions_data:
                student_id = as_int(item.get('student_id'))
                result = item.get('result', 'promoted')
                to_class_id = as_int(item.get('to_class_id'))
                to_section_id = as_int(item.get('to_section_id'))
                remarks = item.get('remarks', '')

                if not student_id:
                    skipped_invalid += 1
                    errors.append('A promotion entry is missing a valid student id')
                    continue
                if result not in valid_results:
                    skipped_invalid += 1
                    errors.append(f'Invalid result "{result}" for student {student_id}')
                    continue
                if student_id in seen_student_ids:
                    skipped_invalid += 1
                    errors.append(f'Student {student_id} appears more than once; only the first entry was used')
                    continue
                seen_student_ids.add(student_id)

                try:
                    # Lock the row so two concurrent runs cannot promote the
                    # same student twice.
                    student = Student.objects.select_for_update().get(id=student_id)
                except Student.DoesNotExist:
                    errors.append(f'Student {student_id} not found')
                    continue

                if StudentPromotion.objects.filter(
                    student=student,
                    from_academic_year=from_year,
                    to_academic_year=to_year,
                ).exists():
                    skipped_already_promoted += 1
                    continue

                if student.academic_year_id != from_year.id or not student.is_active:
                    skipped_not_in_source += 1
                    errors.append(
                        f'{student.admission_no} is not an active student of {from_year.name}; skipped'
                    )
                    continue

                from_class = student.current_class
                from_section = student.section
                if not from_class:
                    skipped_invalid += 1
                    errors.append(f'{student.admission_no} has no current class; skipped')
                    continue

                # Repeated students stay in the same class. A caller that sends
                # a "next class" value must not accidentally promote them.
                if result == 'repeated':
                    to_class = from_class
                elif result in ('promoted', 'repeated'):
                    if to_class_id:
                        try:
                            to_class = ClassRoom.objects.get(id=to_class_id)
                        except ClassRoom.DoesNotExist:
                            skipped_invalid += 1
                            errors.append(f'Class {to_class_id} not found')
                            continue
                    else:
                        current_idx = class_order.index(from_class.id) if from_class.id in class_order else -1
                        next_class_id = class_order[current_idx + 1] if 0 <= current_idx < len(class_order) - 1 else None
                        to_class = ClassRoom.objects.filter(id=next_class_id).first() if next_class_id else None
                        if not to_class:
                            skipped_invalid += 1
                            errors.append(f'{student.admission_no} has no next class; mark as graduated instead')
                            continue
                else:
                    # Graduated / transferred / dropped-out students are no
                    # longer enrolled, but the promotion record still needs a
                    # non-null "to class" for the audit trail.
                    to_class = from_class

                to_section = from_section
                if to_section_id and result in ('promoted', 'repeated'):
                    try:
                        to_section = Section.objects.get(id=to_section_id)
                    except Section.DoesNotExist:
                        skipped_invalid += 1
                        errors.append(f'Section {to_section_id} not found')
                        continue
                    # Sections are linked to classes in setup. If the link has
                    # been configured, refuse a class/section mismatch.
                    if (to_section.class_rooms.exists()
                            and not to_section.class_rooms.filter(id=to_class.id).exists()):
                        skipped_invalid += 1
                        errors.append(
                            f'Section {to_section.name} is not assigned to class {to_class.name}'
                        )
                        continue

                StudentPromotion.objects.create(
                    student=student,
                    from_academic_year=from_year,
                    to_academic_year=to_year,
                    from_class=from_class,
                    to_class=to_class,
                    from_section=from_section,
                    to_section=to_section,
                    result=result,
                    remarks=remarks,
                    promoted_by=request.user,
                )
                created_count += 1

                if result in ('promoted', 'repeated'):
                    # --- CARRY FORWARD: Calculate previous session dues ---
                    if carry_forward_enabled:
                        old_invoices = Invoice.objects.filter(
                            student=student, academic_year=from_year
                        ).prefetch_related('items__fee_head')
                        for inv in old_invoices:
                            for item_obj in inv.items.all():
                                due = item_obj.amount - item_obj.amount_paid
                                if due > 0:
                                    _, created = CarryForwardDue.objects.get_or_create(
                                        student=student,
                                        from_academic_year=from_year,
                                        to_academic_year=to_year,
                                        fee_head=item_obj.fee_head,
                                        month=item_obj.month,
                                        defaults={
                                            'fee_head_name': item_obj.fee_head.name,
                                            'original_amount': item_obj.amount,
                                            'paid_amount': item_obj.amount_paid,
                                            'due_amount': due,
                                        },
                                    )
                                    if created:
                                        carry_forward_count += 1

                    student.current_class = to_class
                    student.section = to_section
                    student.academic_year = to_year
                    student.save()
                    updated_count += 1

                    # --- CARRY OVER: Scholarships (one active row per type/year) ---
                    old_scholarships = Scholarship.objects.filter(
                        student=student, academic_year=from_year, is_active=True
                    )
                    for sch in old_scholarships:
                        values = {
                            'amount': sch.amount,
                            'percentage': sch.percentage,
                            'start_date': to_year.start_date or sch.start_date,
                            'start_date_bs': to_year.start_date_bs or sch.start_date_bs,
                            'end_date': to_year.end_date or sch.end_date,
                            'end_date_bs': to_year.end_date_bs or sch.end_date_bs,
                            'is_active': True,
                            'remarks': f'Carried over from {from_year.name}',
                        }
                        # These models have no DB uniqueness constraint; a legacy
                        # duplicate must not abort the whole batch with
                        # MultipleObjectsReturned.
                        existing = Scholarship.objects.filter(
                            student=student,
                            academic_year=to_year,
                            scholarship_type=sch.scholarship_type,
                        ).first()
                        if existing:
                            for field, value in values.items():
                                setattr(existing, field, value)
                            existing.save()
                        else:
                            Scholarship.objects.create(
                                student=student,
                                academic_year=to_year,
                                scholarship_type=sch.scholarship_type,
                                **values,
                            )
                            scholarships_copied += 1

                    # --- CARRY OVER: Transport Allocations ---
                    old_transport = TransportAllocation.objects.filter(
                        student=student, academic_year=from_year, is_active=True
                    )
                    for t in old_transport:
                        values = {
                            'route': t.route,
                            'stop': t.stop,
                            'vehicle': t.vehicle,
                            'seat_no': t.seat_no,
                            'effective_from': to_year.start_date or t.effective_from,
                            'effective_to': to_year.end_date or t.effective_to,
                            'is_active': True,
                            'remarks': t.remarks,
                        }
                        existing = TransportAllocation.objects.filter(
                            student=student, academic_year=to_year
                        ).order_by('-id').first()
                        if existing:
                            for field, value in values.items():
                                setattr(existing, field, value)
                            existing.save()
                        else:
                            TransportAllocation.objects.create(
                                student=student, academic_year=to_year, **values
                            )
                            transport_copied += 1

                    # --- CARRY OVER: Hostel Allocations ---
                    old_hostel = HostelAllocation.objects.filter(
                        student=student, academic_year=from_year, is_active=True
                    )
                    for h in old_hostel:
                        values = {
                            'bed': h.bed,
                            'room': h.room,
                            'building': h.building,
                            'start_date': to_year.start_date or h.start_date,
                            'start_date_bs': to_year.start_date_bs or h.start_date_bs,
                            'end_date': to_year.end_date or h.end_date,
                            'end_date_bs': to_year.end_date_bs or h.end_date_bs,
                            'rent_amount': h.rent_amount,
                            'deposit_amount': h.deposit_amount,
                            'is_active': True,
                            'remarks': f'Carried over from {from_year.name}',
                        }
                        try:
                            with transaction.atomic():
                                existing = HostelAllocation.objects.filter(
                                    student=student, academic_year=to_year, is_active=True
                                ).order_by('-id').first()
                                if existing:
                                    for field, value in values.items():
                                        setattr(existing, field, value)
                                    existing.save()
                                else:
                                    HostelAllocation.objects.create(
                                        student=student, academic_year=to_year, **values
                                    )
                                    hostel_copied += 1
                        except IntegrityError:
                            errors.append(
                                f'{student.admission_no}: hostel bed {h.bed} is not available in {to_year.name}'
                            )

                    promoted_student_ids.append({
                        'student_id': student.id,
                        'class_id': to_class.id,
                    })
                else:
                    student.is_active = False
                    student.save()

                # --- STUDENT HISTORY: Record the outcome ---
                today = timezone.localdate()
                today_bs = to_year.start_date_bs or ''
                if result == 'promoted':
                    description = f'Promoted from {from_class.name} to {to_class.name} for {to_year.name}'
                elif result == 'repeated':
                    description = f'Repeated in {from_class.name} for {to_year.name}'
                else:
                    description = f'{result.title()} from {from_class.name} for {to_year.name}'
                if remarks:
                    description += f' ({remarks})'
                StudentHistory.objects.create(
                    student=student,
                    event_type='promotion',
                    description=description,
                    reference_date=today,
                    reference_date_bs=today_bs,
                    created_by=request.user,
                )

                existing_record = StudentAcademicRecord.objects.filter(
                    student=student, academic_year=to_year
                ).first()
                StudentAcademicRecord.objects.update_or_create(
                    student=student,
                    academic_year=to_year,
                    defaults={
                        'class_room': to_class,
                        'section': to_section,
                        'roll_no': (existing_record.roll_no if existing_record else student.roll_no) or student.roll_no or '',
                        'status': 'active' if result in ('promoted', 'repeated') else 'inactive',
                        'promotion_status': result,
                    },
                )

            # --- AUTO-GENERATE FEE STRUCTURES & INVOICES FOR NEW SESSION ---
            # Check if FeeStructure exists for the new year
            for promo in promoted_student_ids:
                sid = promo['student_id']
                cid = promo['class_id']
                structures = FeeStructure.objects.filter(
                    class_room_id=cid, academic_year=to_year
                ).select_related('fee_head')
                if not structures.exists():
                    continue

                try:
                    student_obj = Student.objects.get(id=sid)
                except Student.DoesNotExist:
                    continue

                today = timezone.localdate()
                month_names = [m[0] for m in FEE_MONTHS]

                existing_items = set(
                    InvoiceItem.objects.filter(
                        invoice__student=student_obj,
                        invoice__academic_year=to_year,
                    ).values_list('fee_head_id', 'month')
                )

                new_items = []
                for fs in structures:
                    fee_head = fs.fee_head
                    if fee_head.frequency == 'one_time':
                        key = (fee_head.id, '')
                        if key not in existing_items:
                            new_items.append((fee_head, '', fs.amount))
                            existing_items.add(key)
                    else:
                        if fee_head.condition == 'exam':
                            from apps.fees.services import get_exam_months_for_academic_year
                            exam_months = get_exam_months_for_academic_year(to_year)
                            if not exam_months:
                                continue
                            collection = exam_months
                        elif fee_head.condition in ('transport', 'computer_lab', 'library'):
                            collection = ['Baisakh']
                        else:
                            collection = fee_head.get_collection_months()
                        for month in collection:
                            key = (fee_head.id, month)
                            if key not in existing_items:
                                new_items.append((fee_head, month, fs.amount))
                                existing_items.add(key)

                if new_items:
                    inv = Invoice.objects.create(
                        student=student_obj,
                        academic_year=to_year,
                        invoice_no=next_invoice_no(),
                        issue_date=today,
                        due_date=today,
                        status='unpaid',
                        amount_paid=0,
                    )
                    for fh, mon, amt in new_items:
                        InvoiceItem.objects.create(
                            invoice=inv,
                            fee_head=fh,
                            amount=amt,
                            amount_paid=0,
                            month=mon,
                        )
                    invoices_generated += 1

            # The wizard starts a new academic year: make the target session
            # active so every other screen immediately sees the promoted roster.
            if created_count > 0 and not to_year.is_current:
                AcademicYear.objects.filter(is_current=True).exclude(id=to_year.id).update(is_current=False)
                to_year.is_current = True
                to_year.save(update_fields=['is_current'])
                session_advanced = True

        return Response({
            'success': True,
            'promotions_created': created_count,
            'students_updated': updated_count,
            'carry_forward_dues_created': carry_forward_count,
            'invoices_generated': invoices_generated,
            'scholarships_copied': scholarships_copied,
            'transport_copied': transport_copied,
            'hostel_copied': hostel_copied,
            'carry_forward_enabled': carry_forward_enabled,
            'skipped_already_promoted': skipped_already_promoted,
            'skipped_not_in_source': skipped_not_in_source,
            'skipped_invalid': skipped_invalid,
            'session_advanced': session_advanced,
            'active_year': to_year.name if (session_advanced or to_year.is_current) else from_year.name,
            'errors': errors,
            'message': (
                f'{created_count} promotions recorded, {updated_count} students updated. '
                f'{carry_forward_count} carry-forward dues created. '
                f'{invoices_generated} new session invoices generated. '
                f'{scholarships_copied} scholarships, {transport_copied} transport, {hostel_copied} hostel allocations carried over.'
                + (f' {skipped_already_promoted} already-promoted students were skipped.' if skipped_already_promoted else '')
                + (f' Active session is now {to_year.name}.' if session_advanced else '')
            ),
        })


class TeacherSubjectViewSet(viewsets.ModelViewSet):
    queryset = TeacherSubject.objects.select_related('teacher', 'subject').all()
    serializer_class = TeacherSubjectSerializer
    filterset_fields = ['teacher', 'subject', 'academic_year']

    def get_queryset(self):
        qs = super().get_queryset()
        academic_year = self.request.query_params.get('academic_year')
        if academic_year:
            qs = qs.filter(academic_year_id=academic_year)
        elif self.request.academic_year:
            qs = qs.filter(academic_year=self.request.academic_year)
        else:
            qs = qs.none()
        return qs


class ScholarshipViewSet(viewsets.ModelViewSet):
    queryset = Scholarship.objects.select_related('student', 'academic_year').all()
    serializer_class = ScholarshipSerializer
    filterset_fields = ['student', 'scholarship_type', 'is_active']
    search_fields = ['student__first_name', 'student__admission_no']

    def get_queryset(self):
        qs = super().get_queryset()
        ids = portal_student_ids(self.request.user)
        if ids is not None:
            qs = qs.filter(student_id__in=ids)
        academic_year = self.request.query_params.get('academic_year')
        if academic_year:
            qs = qs.filter(academic_year_id=academic_year)
        elif self.request.academic_year:
            qs = qs.filter(academic_year=self.request.academic_year)
        # If no academic_year specified, return all scholarships (no filter)

        has_refund = self.request.query_params.get('has_refund')
        if has_refund and has_refund.lower() in ('true', '1', 'yes'):
            qs = qs.filter(invoices__refunds__isnull=False).distinct()

        return qs

    def perform_create(self, serializer):
        scholarship = serializer.save()
        self._sync_to_fee_setup(scholarship)

    def perform_update(self, serializer):
        scholarship = serializer.save()
        self._sync_to_fee_setup(scholarship)

    def perform_destroy(self, instance):
        student = instance.student
        academic_year = instance.academic_year
        instance.delete()
        self._clear_fee_setup(student, academic_year)

    @staticmethod
    def _sync_to_fee_setup(scholarship):
        """Project a scholarship record onto the fee engine.

        Delegates to the shared helper so a Scholarship row and the
        `is_scholarship` flag on the student record reach the engine the same way
        - they are the same promise, so they must not be able to drift apart. The
        unpaid charges already on invoices are resynced too, otherwise granting a
        scholarship would only change next month's bill.
        """
        from apps.fees.models import StudentFeeSetup
        from apps.fees.services import apply_scholarship_to_fee_setups, resync_student_charges

        student = scholarship.student
        academic_year = scholarship.academic_year
        label = scholarship.get_scholarship_type_display()
        is_full = scholarship.scholarship_type == 'full'
        pct = Decimal('100') if is_full else (scholarship.percentage or Decimal('0'))
        apply_scholarship_to_fee_setups(student, academic_year, pct, label)

        # A scholarship quoted as a fixed amount rather than a percentage has no
        # pct to hand the engine, so it goes on as a fixed discount on the same
        # rows - one figure across every head, which is how the fee screens read it.
        if not pct and scholarship.amount:
            StudentFeeSetup.objects.filter(
                student=student, academic_year=academic_year, scholarship=label,
            ).update(discount=scholarship.amount)

        resync_student_charges(
            student_id=student.id, academic_year_id=academic_year.id)

    @staticmethod
    def _clear_fee_setup(student, academic_year):
        from apps.fees.models import StudentFeeSetup
        from apps.fees.services import resync_student_charges

        # Any non-empty label: the row was written by a scholarship, whose label
        # is the type ("Full", "Merit Based", ...), not the generic one. A discount
        # typed in by hand carries no label and is left alone.
        StudentFeeSetup.objects.filter(
            student=student, academic_year=academic_year,
        ).exclude(scholarship='').update(
            discount_pct=Decimal('0'), discount=Decimal('0'), scholarship=''
        )
        resync_student_charges(
            student_id=student.id, academic_year_id=academic_year.id)


class AdmissionApplicationViewSet(viewsets.ModelViewSet):
    queryset = AdmissionApplication.objects.select_related('applying_for_class', 'created_by').all()
    serializer_class = AdmissionApplicationSerializer
    filterset_fields = ['status', 'applying_for_class', 'gender']
    search_fields = ['application_no', 'first_name', 'last_name', 'phone']

    def get_queryset(self):
        qs = super().get_queryset()
        # Admission forms are staff-only paperwork; a pupil or parent sees none.
        ids = portal_student_ids(self.request.user)
        return qs.none() if ids is not None else qs


class ClassSubjectMappingViewSet(viewsets.ModelViewSet):
    queryset = ClassSubjectMapping.objects.select_related(
        'class_room', 'subject', 'exam_type'
    ).all()
    serializer_class = ClassSubjectMappingSerializer
    filterset_fields = ['class_room', 'subject', 'exam_type', 'is_active']
    search_fields = ['class_room__name', 'subject__name']
    ordering_fields = ['order', 'class_room__name', 'subject__name', 'full_marks']
