from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from django.db import transaction, models
from django.db.models import Count, Q
from django.db.models.functions import Cast
from decimal import Decimal
from .utils import generate_next_admission_no
from .models import (AcademicYear, ClassRoom, Section, Student, StudentType,
                     StudentBatch, StudentGroup, StudentSubtype, StudentCaste,
                     StudentHobby, GuardianRelation, GuardianGroup,
                     Faculty, Level, Program, DocumentName,
                     Guardian, StudentDocument, StudentMedical,
                     StudentHistory, StudentPromotion, StudentAcademicRecord, TeacherSubject,
                     Scholarship, AdmissionApplication)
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
                           ScholarshipSerializer, AdmissionApplicationSerializer)


class AcademicYearViewSet(viewsets.ModelViewSet):
    queryset = AcademicYear.objects.all()
    serializer_class = AcademicYearSerializer
    filterset_fields = ['is_current']
    search_fields = ['name']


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
        academic_year = self.request.query_params.get('academic_year')
        if academic_year:
            qs = qs.filter(academic_year_id=academic_year)
        elif self.request.academic_year:
            qs = qs.filter(academic_year=self.request.academic_year)
        else:
            qs = qs.none()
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
            return AcademicYear.objects.filter(id=year_id).first()
        return getattr(request, 'academic_year', None)

    @action(detail=False, methods=['post'])
    def bulk_delete(self, request):
        ids = request.data.get('ids', [])
        if not ids:
            return Response({'detail': 'No student IDs provided'}, status=status.HTTP_400_BAD_REQUEST)
        deleted_count, _ = Student.objects.filter(id__in=ids).delete()
        return Response({'deleted': deleted_count, 'message': f'{deleted_count} students deleted'})

    @action(detail=False, methods=['post'])
    def cleanup_per_class(self, request):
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
            qs = qs.filter(academic_year_id=academic_year)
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


class StudentDocumentViewSet(viewsets.ModelViewSet):
    queryset = StudentDocument.objects.select_related('student').all()
    serializer_class = StudentDocumentSerializer
    filterset_fields = ['student', 'document_type', 'verified']


class StudentMedicalViewSet(viewsets.ModelViewSet):
    queryset = StudentMedical.objects.select_related('student').all()
    serializer_class = StudentMedicalSerializer
    filterset_fields = ['student']


class StudentHistoryViewSet(viewsets.ModelViewSet):
    queryset = StudentHistory.objects.select_related('student', 'created_by').all()
    serializer_class = StudentHistorySerializer
    filterset_fields = ['student', 'event_type']
    ordering_fields = ['-reference_date']

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class StudentPromotionViewSet(viewsets.ModelViewSet):
    queryset = StudentPromotion.objects.select_related(
        'student', 'from_class', 'to_class', 'from_section', 'to_section',
        'from_academic_year', 'to_academic_year').all()
    serializer_class = StudentPromotionSerializer
    filterset_fields = ['student', 'from_class', 'to_class', 'result', 'from_academic_year', 'to_academic_year']
    ordering_fields = ['-promoted_date']

    def perform_create(self, serializer):
        serializer.save(promoted_by=self.request.user)

    @action(detail=False, methods=['get'])
    def wizard_preview(self, request):
        from_academic_year_id = request.query_params.get('from_academic_year')
        from_class_id = request.query_params.get('from_class')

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
        class_map = {c.id: c for c in classrooms}
        class_order = [c.id for c in classrooms]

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
            })

        return Response({
            'students': results,
            'classrooms': [{'id': c.id, 'name': c.name} for c in classrooms],
            'total_students': len(results),
        })

    @action(detail=False, methods=['post'])
    def start_new_year(self, request):
        from_academic_year_id = request.data.get('from_academic_year_id')
        to_academic_year_id = request.data.get('to_academic_year_id')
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

        created_count = 0
        updated_count = 0
        carry_forward_count = 0
        invoices_generated = 0
        scholarships_copied = 0
        transport_copied = 0
        hostel_copied = 0
        errors = []

        from apps.fees.models import (Invoice, InvoiceItem, FeeStructure, CarryForwardDue,
                                       NEPAL_MONTHS as FEE_MONTHS)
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
            for item in promotions_data:
                student_id = item.get('student_id')
                result = item.get('result', 'promoted')
                to_class_id = item.get('to_class_id')
                to_section_id = item.get('to_section_id')
                remarks = item.get('remarks', '')

                try:
                    student = Student.objects.get(id=student_id)
                except Student.DoesNotExist:
                    errors.append(f'Student {student_id} not found')
                    continue

                from_class = student.current_class
                from_section = student.section

                to_class = None
                to_section = None
                if to_class_id:
                    try:
                        to_class = ClassRoom.objects.get(id=to_class_id)
                    except ClassRoom.DoesNotExist:
                        errors.append(f'Class {to_class_id} not found')
                        continue
                if to_section_id:
                    try:
                        to_section = Section.objects.get(id=to_section_id)
                    except Section.DoesNotExist:
                        errors.append(f'Section {to_section_id} not found')
                        continue

                StudentPromotion.objects.create(
                    student=student,
                    from_academic_year=from_year,
                    to_academic_year=to_year,
                    from_class=from_class,
                    to_class=to_class or from_class,
                    from_section=from_section,
                    to_section=to_section,
                    result=result,
                    remarks=remarks,
                    promoted_by=request.user,
                )
                created_count += 1

                if result in ('promoted', 'repeated') and to_class:
                    # --- CARRY FORWARD: Calculate previous session dues ---
                    if carry_forward_enabled:
                        old_invoices = Invoice.objects.filter(
                            student=student, academic_year=from_year
                        ).prefetch_related('items__fee_head')
                        for inv in old_invoices:
                            for item_obj in inv.items.all():
                                due = item_obj.amount - item_obj.amount_paid
                                if due > 0:
                                    CarryForwardDue.objects.create(
                                        student=student,
                                        from_academic_year=from_year,
                                        to_academic_year=to_year,
                                        fee_head=item_obj.fee_head,
                                        fee_head_name=item_obj.fee_head.name,
                                        month=item_obj.month,
                                        original_amount=item_obj.amount,
                                        paid_amount=item_obj.amount_paid,
                                        due_amount=due,
                                    )
                                    carry_forward_count += 1

                    student.current_class = to_class
                    student.section = to_section
                    student.academic_year = to_year
                    student.save()
                    updated_count += 1

                    # --- CARRY OVER: Scholarships ---
                    old_scholarships = Scholarship.objects.filter(
                        student=student, academic_year=from_year, is_active=True
                    )
                    for sch in old_scholarships:
                        Scholarship.objects.create(
                            student=student,
                            scholarship_type=sch.scholarship_type,
                            amount=sch.amount,
                            percentage=sch.percentage,
                            academic_year=to_year,
                            start_date=to_year.start_date,
                            start_date_bs=to_year.start_date_bs,
                            end_date=to_year.end_date,
                            end_date_bs=to_year.end_date_bs,
                            is_active=True,
                            remarks=f'Carried over from {from_year.name}',
                        )
                        scholarships_copied += 1

                    # --- CARRY OVER: Transport Allocations ---
                    old_transport = TransportAllocation.objects.filter(
                        student=student, academic_year=from_year, is_active=True
                    )
                    for t in old_transport:
                        TransportAllocation.objects.update_or_create(
                            student=student,
                            academic_year=to_year,
                            defaults={
                                'route': t.route,
                                'stop': t.stop,
                                'vehicle': t.vehicle,
                                'is_active': True,
                            }
                        )
                        transport_copied += 1

                    # --- CARRY OVER: Hostel Allocations ---
                    old_hostel = HostelAllocation.objects.filter(
                        student=student, academic_year=from_year, is_active=True
                    )
                    for h in old_hostel:
                        HostelAllocation.objects.create(
                            student=student,
                            bed=h.bed,
                            room=h.room,
                            building=h.building,
                            academic_year=to_year,
                            start_date=to_year.start_date,
                            start_date_bs=to_year.start_date_bs,
                            end_date=to_year.end_date,
                            end_date_bs=to_year.end_date_bs,
                            rent_amount=h.rent_amount,
                            deposit_amount=h.deposit_amount,
                            is_active=True,
                            remarks=f'Carried over from {from_year.name}',
                        )
                        hostel_copied += 1

                    # --- STUDENT HISTORY: Record promotion event ---
                    today = datetime.date.today()
                    today_bs = to_year.start_date_bs or ''
                    StudentHistory.objects.create(
                        student=student,
                        event_type='promotion',
                        description=f'Promoted from {from_class.name} to {to_class.name} for {to_year.name}' + (f' ({remarks})' if remarks else ''),
                        reference_date=today,
                        reference_date_bs=today_bs,
                        created_by=request.user,
                    )

                    StudentAcademicRecord.objects.update_or_create(
                        student=student,
                        academic_year=to_year,
                        defaults={
                            'class_room': to_class,
                            'section': to_section,
                            'roll_no': '',
                            'status': 'active',
                            'promotion_status': 'active',
                        }
                    )

                    promoted_student_ids.append({
                        'student_id': student.id,
                        'class_id': to_class.id,
                    })

                elif result == 'graduated':
                    student.is_active = False
                    student.save()
                elif result in ('transferred', 'dropped'):
                    student.is_active = False
                    student.save()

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

                today = datetime.date.today()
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
                        invoice_no=f'INV-{Invoice.objects.count() + 1:06d}',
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
            'errors': errors,
            'message': (
                f'{created_count} promotions recorded, {updated_count} students updated. '
                f'{carry_forward_count} carry-forward dues created. '
                f'{invoices_generated} new session invoices generated. '
                f'{scholarships_copied} scholarships, {transport_copied} transport, {hostel_copied} hostel allocations carried over.'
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
