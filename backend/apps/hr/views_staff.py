"""API for the Staff Management module.

Design rules followed here:
* Everything hangs off `Employee` - no second staff/teacher/person table.
* Aggregates are computed in SQL and returned small. No endpoint tells the
  browser to download a table so it can `reduce()` it.
* Salary and bank fields are stripped server-side for users without permission,
  so a leaked API response cannot expose them.
* Exiting a staff member deactivates them; it never deletes history.
"""
from datetime import timedelta

from django.db import transaction
from django.db.models import Count, Q, Sum, Max
from django.utils import timezone
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated

from .permissions import IsAdminOrAccountant
from rest_framework.response import Response

from .models import (
    Department, Designation, Employee, LeaveType, EmployeeLeave,
    StaffType, EmploymentType, Shift, EmployeeQualification,
    StaffDocumentType, EmployeeDocument, TrainingType, EmployeeTraining,
    PerformanceCriterion, PerformanceEvaluation, ContractType, EmployeeContract,
    EmployeeTransfer, ExitType, EmployeeExit, ClearanceRecord,
    Asset, AssetAssignment, LeaveBalance, HRSetting, SalaryStructure, Payslip,
)
from .serializers import (
    DepartmentSerializer, DesignationSerializer,
    LeaveTypeSerializer, EmployeeLeaveSerializer,
    SalaryStructureSerializer, PayslipSerializer,
)
# EmployeeList/Detail are imported from serializers_staff, NOT from serializers:
# those are the subclasses that strip salary/bank fields for users without the
# permission. Importing the originals here would silently bypass the gate.
from .serializers_staff import (
    EmployeeListSerializer, EmployeeDetailSerializer,
    StaffTypeSerializer, EmploymentTypeSerializer, ShiftSerializer,
    EmployeeQualificationSerializer, StaffDocumentTypeSerializer, EmployeeDocumentSerializer,
    TrainingTypeSerializer, EmployeeTrainingSerializer, PerformanceCriterionSerializer,
    PerformanceEvaluationSerializer, ContractTypeSerializer, EmployeeContractSerializer,
    EmployeeTransferSerializer, ExitTypeSerializer, EmployeeExitSerializer,
    ClearanceRecordSerializer, AssetSerializer, AssetAssignmentSerializer,
    LeaveBalanceSerializer, HRSettingSerializer, _can_view_sensitive,
)
from .services import next_employee_code, log_staff_action


# ------------------------------------------------------------------ setup tables

class StaffTypeViewSet(viewsets.ModelViewSet):
    queryset = StaffType.objects.annotate(employee_count=Count('employees')).order_by('category', 'name')
    serializer_class = StaffTypeSerializer
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['category', 'is_active']
    search_fields = ['name', 'code']


class EmploymentTypeViewSet(viewsets.ModelViewSet):
    queryset = EmploymentType.objects.order_by('name')
    serializer_class = EmploymentTypeSerializer
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['is_active', 'is_contractual']
    search_fields = ['name', 'code']


class ShiftViewSet(viewsets.ModelViewSet):
    queryset = Shift.objects.order_by('start_time', 'name')
    serializer_class = ShiftSerializer
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['is_active']


class StaffDocumentTypeViewSet(viewsets.ModelViewSet):
    queryset = StaffDocumentType.objects.order_by('name')
    serializer_class = StaffDocumentTypeSerializer
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['is_active', 'has_expiry']


class TrainingTypeViewSet(viewsets.ModelViewSet):
    queryset = TrainingType.objects.order_by('name')
    serializer_class = TrainingTypeSerializer
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['is_active']


class PerformanceCriterionViewSet(viewsets.ModelViewSet):
    queryset = PerformanceCriterion.objects.order_by('name')
    serializer_class = PerformanceCriterionSerializer
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['is_active', 'applies_to']


class ContractTypeViewSet(viewsets.ModelViewSet):
    queryset = ContractType.objects.order_by('name')
    serializer_class = ContractTypeSerializer
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['is_active']


class ExitTypeViewSet(viewsets.ModelViewSet):
    queryset = ExitType.objects.order_by('name')
    serializer_class = ExitTypeSerializer
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['is_active']


class HRSettingView(viewsets.ViewSet):
    permission_classes = [IsAdminOrAccountant]

    def list(self, request):
        return Response(HRSettingSerializer(HRSetting.load()).data)

    def _save(self, request):
        """Both PUT and PATCH land here.

        There is one settings row, so a PUT that sent a partial body used to
        wipe everything it left out. The only sensible semantics for a
        singleton are "change what you mention" - and the policy screen sends a
        PATCH, which without an explicit handler came back 405 and saved
        nothing.
        """
        s = HRSetting.load()
        ser = HRSettingSerializer(s, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)

    update = _save
    partial_update = _save



# ------------------------------------------------------------------ employee

class EmployeeViewSet(viewsets.ModelViewSet):
    """Single source of truth for staff.

    `Employee.user` is the optional login link, so one row can be a teacher,
    an admin and a payroll employee at once without duplicate records.
    """
    permission_classes = [IsAdminOrAccountant]
    # Declared as a class attribute (not only in get_queryset) so DRF's router
    # can derive the URL basename.
    queryset = Employee.objects.all()
    filterset_fields = ['department', 'designation', 'staff_type', 'employment_type',
                        'shift', 'gender', 'is_active', 'working_status', 'branch']
    search_fields = ['employee_code', 'first_name', 'middle_name', 'last_name', 'phone',
                     'email', 'citizenship_no', 'department__name', 'designation__name']
    ordering_fields = ['employee_code', 'first_name', 'last_name', 'joining_date']

    def get_queryset(self):
        # `annotate()` with an aggregate sets a GROUP BY, and a GROUP BY makes
        # Django report the queryset as unordered even though the model has
        # `Meta.ordering`. An unordered queryset that is then paginated is not
        # untidy, it is wrong: page 2 can repeat a row from page 1 or skip one
        # entirely, so a staff list longer than the page size quietly shows the
        # wrong people. The order is therefore stated explicitly.
        qs = (Employee.objects
              .select_related('department', 'designation', 'staff_type', 'user',
                              'branch', 'reporting_manager')
              .prefetch_related('subject_assignments__subject', 'subject_assignments__class_room',
                                'documents__document_type', 'contracts', 'asset_assignments__asset')
              .annotate(subject_count=Count('subject_assignments'))
              .order_by('employee_code'))
        if self.request.query_params.get('include_exited') not in ('1', 'true', 'True'):
            qs = qs.exclude(working_status='Exited')
        return qs


    def get_object(self):
        """Detail access must still reach an exited staff member.

        The list queryset hides exited rows, but their profile, history and
        documents are exactly what HR needs to see. Fall back to the unfiltered
        queryset for a direct id lookup.
        """
        queryset = self.filter_queryset(self.get_queryset())
        lookup = self.kwargs.get(self.lookup_field or 'pk')
        obj = queryset.filter(**{self.lookup_field or 'pk': lookup}).first()
        if obj is None:
            obj = Employee.objects.filter(**{self.lookup_field or 'pk': lookup}).first()
        if obj is None:
            from django.http import Http404
            raise Http404
        self.check_object_permissions(self.request, obj)
        return obj

    def get_serializer_class(self):
        if self.action == 'list':
            return EmployeeListSerializer
        return EmployeeDetailSerializer

    def perform_create(self, serializer):
        payload = serializer.validated_data
        if not payload.get('employee_code'):
            payload['employee_code'] = next_employee_code()
        with transaction.atomic():
            emp = serializer.save()
            log_staff_action(self.request, 'CREATE', emp, 'Employee', employee=emp)
        serializer.instance = emp

    def perform_update(self, serializer):
        emp = serializer.instance
        watched = ('department', 'designation', 'employment_type', 'working_status',
                   'staff_type', 'salary' if hasattr(emp, 'salary') else None)
        before = {f: str(getattr(emp, f, None)) for f in watched if f}
        with transaction.atomic():
            emp = serializer.save()
            log_staff_action(self.request, 'UPDATE', emp, 'Employee', employee=emp,
                             before=before)
        serializer.instance = emp

    def perform_destroy(self, instance):
        """Staff are never hard-deleted - deactivate instead so attendance,
        payroll, leave and document history survive.

        `EmployeeExit` is PROTECTed, so a hard delete would raise; we still only
        ever flip the flags here.
        """
        instance.is_active = False
        instance.working_status = 'Exited'
        instance.save(update_fields=['is_active', 'working_status', 'updated_at'])
        log_staff_action(self.request, 'DEACTIVATE', instance, 'Employee', employee=instance)

    @action(detail=True, methods=['post'])
    def deactivate(self, request, pk=None):
        emp = self.get_object()
        emp.is_active = False
        emp.working_status = 'Exited'
        emp.exit_date = request.data.get('exit_date') or timezone.localdate()
        emp.save(update_fields=['is_active', 'working_status', 'exit_date', 'updated_at'])
        log_staff_action(request, 'DEACTIVATE', emp, 'Employee', employee=emp)
        return Response(EmployeeDetailSerializer(emp, context={'request': request}).data)

    @action(detail=True, methods=['post'])
    def reactivate(self, request, pk=None):
        emp = self.get_object()
        emp.is_active = True
        emp.working_status = 'Active'
        emp.exit_date = None
        emp.save(update_fields=['is_active', 'working_status', 'exit_date', 'updated_at'])
        log_staff_action(request, 'REACTIVATE', emp, 'Employee', employee=emp)
        return Response(EmployeeDetailSerializer(emp, context={'request': request}).data)

    @action(detail=True, methods=['get'])
    def subjects(self, request, pk=None):
        from .serializers import TeacherSubjectAssignmentSerializer
        emp = self.get_object()
        rows = emp.subject_assignments.select_related('subject', 'class_room', 'academic_year')
        return Response(TeacherSubjectAssignmentSerializer(rows, many=True).data)

    @action(detail=True, methods=['get'])
    def profile(self, request, pk=None):
        """Everything the staff profile page needs, in one round-trip."""
        emp = self.get_object()
        ctx = {'request': request}
        # The UI must be told whether salary data was withheld, not left to
        # guess from empty arrays - "no salary recorded yet" and "not allowed
        # to see salary" look identical otherwise.
        can_salary = _can_view_sensitive(request)
        data = {
            'can_view_salary': can_salary,
            'employee': EmployeeDetailSerializer(emp, context=ctx).data,
            'qualifications': EmployeeQualificationSerializer(emp.qualifications.all(), many=True, context=ctx).data,
            'documents': EmployeeDocumentSerializer(emp.documents.select_related('document_type'), many=True, context=ctx).data,
            'trainings': EmployeeTrainingSerializer(emp.trainings.all(), many=True, context=ctx).data,
            'contracts': EmployeeContractSerializer(emp.contracts.select_related('contract_type'), many=True, context=ctx).data,
            'transfers': EmployeeTransferSerializer(
                emp.transfers.select_related('previous_designation', 'new_designation',
                                             'previous_department', 'new_department'),
                many=True, context=ctx).data,
            'performances': PerformanceEvaluationSerializer(emp.performances.select_related('evaluator'), many=True, context=ctx).data,
            'assets': AssetAssignmentSerializer(emp.asset_assignments.select_related('asset'), many=True, context=ctx).data,
            'leave_balances': LeaveBalanceSerializer(emp.leave_balances.select_related('leave_type'), many=True, context=ctx).data,
            'leaves': EmployeeLeaveSerializer(emp.leaves.select_related('leave_type'), many=True, context=ctx).data,
            'salary_history': SalaryStructureSerializer(
                emp.salary_structures.order_by('-effective_from'), many=True, context=ctx).data,
            'payslips': PayslipSerializer(
                emp.payslips.order_by('-year', '-month'), many=True, context=ctx).data,
        }
        if not can_salary:
            data['salary_history'] = []
            data['payslips'] = []
        return Response(data)


# ------------------------------------------------------------------ children

class _EmployeeChildViewSet(viewsets.ModelViewSet):
    """Shared behaviour for everything hanging off an employee."""
    employee_field = 'employee'
    extra_filters = {}

    def get_queryset(self):
        qs = self.queryset
        params = self.request.query_params
        for f in list(self.extra_filters) + [self.employee_field]:
            v = params.get(f)
            if v:
                qs = qs.filter(**{f: v})
        if params.get('from_date'):
            qs = qs.filter(**{f'{self.date_filter}__gte': params['from_date']})
        if params.get('to_date'):
            qs = qs.filter(**{f'{self.date_filter}__lte': params['to_date']})
        return qs

    date_filter = 'created_at'

    def perform_create(self, serializer):
        obj = serializer.save()
        log_staff_action(self.request, 'CREATE', obj, self.audit_model, employee=getattr(obj, self.employee_field, None))

    def perform_update(self, serializer):
        obj = serializer.save()
        log_staff_action(self.request, 'UPDATE', obj, self.audit_model, employee=getattr(obj, self.employee_field, None))

    audit_model = 'Record'


class EmployeeQualificationViewSet(_EmployeeChildViewSet):
    queryset = EmployeeQualification.objects.select_related('employee').all()
    serializer_class = EmployeeQualificationSerializer
    permission_classes = [IsAdminOrAccountant]
    audit_model = 'Qualification'


class EmployeeDocumentViewSet(_EmployeeChildViewSet):
    queryset = EmployeeDocument.objects.select_related('employee', 'document_type', 'uploaded_by').all()
    serializer_class = EmployeeDocumentSerializer
    permission_classes = [IsAdminOrAccountant]
    audit_model = 'StaffDocument'
    date_filter = 'uploaded_at'
    extra_filters = {'document_type'}

    def perform_create(self, serializer):
        obj = serializer.save(uploaded_by=self.request.user)
        log_staff_action(self.request, 'UPLOAD', obj, 'StaffDocument', employee=obj.employee)


class EmployeeTrainingViewSet(_EmployeeChildViewSet):
    queryset = EmployeeTraining.objects.select_related('employee', 'training_type').all()
    serializer_class = EmployeeTrainingSerializer
    permission_classes = [IsAdminOrAccountant]
    audit_model = 'Training'
    date_filter = 'start_date'
    extra_filters = {'training_type'}


class PerformanceEvaluationViewSet(_EmployeeChildViewSet):
    queryset = PerformanceEvaluation.objects.select_related('employee', 'evaluator', 'academic_year').all()
    serializer_class = PerformanceEvaluationSerializer
    permission_classes = [IsAdminOrAccountant]
    audit_model = 'Performance'
    date_filter = 'created_at'
    extra_filters = {'academic_year'}

    def perform_create(self, serializer):
        obj = serializer.save(evaluator=self.request.user)
        self._recalculate(obj)
        log_staff_action(self.request, 'CREATE', obj, 'Performance', employee=obj.employee)

    def perform_update(self, serializer):
        obj = serializer.save()
        self._recalculate(obj)
        log_staff_action(self.request, 'UPDATE', obj, 'Performance', employee=obj.employee)

    @staticmethod
    def _recalculate(obj):
        """Weighted overall score, so a client cannot send an arbitrary total."""
        from decimal import Decimal
        criteria = {c.code: c for c in PerformanceCriterion.objects.filter(is_active=True)}
        total_w = Decimal('0')
        total_s = Decimal('0')
        for code, raw in (obj.scores or {}).items():
            c = criteria.get(code)
            if not c:
                continue
            try:
                score = Decimal(str(raw))
            except Exception:
                continue
            if score > c.max_score:
                score = c.max_score
            total_w += c.weight
            total_s += score * c.weight
        obj.overall_score = (total_s / total_w).quantize(Decimal('0.01')) if total_w else Decimal('0')
        obj.save(update_fields=['overall_score', 'updated_at'])


class EmployeeContractViewSet(_EmployeeChildViewSet):
    queryset = EmployeeContract.objects.select_related('employee', 'contract_type').all()
    serializer_class = EmployeeContractSerializer
    permission_classes = [IsAdminOrAccountant]
    audit_model = 'Contract'
    date_filter = 'start_date'
    extra_filters = {'contract_type', 'is_renewed'}

    def to_representation(self, data):
        rep = super().to_representation(data)
        # A plain Serializer has no .request attribute - it comes from context.
        if not _can_view_sensitive(self.context.get('request')):
            rep.pop('salary', None)
        return rep

    def perform_create(self, serializer):
        obj = serializer.save()
        emp = obj.employee
        emp.contract_start_date = obj.start_date
        emp.contract_end_date = obj.end_date
        emp.save(update_fields=['contract_start_date', 'contract_end_date', 'updated_at'])
        log_staff_action(self.request, 'CREATE', obj, 'Contract', employee=emp)


class EmployeeTransferViewSet(_EmployeeChildViewSet):
    """Appends history. Never rewrites a previous row."""

    queryset = EmployeeTransfer.objects.select_related(
        'employee', 'previous_designation', 'new_designation', 'previous_department', 'new_department').all()
    serializer_class = EmployeeTransferSerializer
    permission_classes = [IsAdminOrAccountant]
    audit_model = 'Transfer'
    date_filter = 'effective_date'
    extra_filters = {'transfer_type'}

    def perform_create(self, serializer):
        with transaction.atomic():
            obj = serializer.save(approved_by=self.request.user)
            emp = obj.employee
            fields = ['updated_at']
            if obj.new_designation_id:
                emp.designation_id = obj.new_designation_id
                fields.append('designation')
            if obj.new_department_id:
                emp.department_id = obj.new_department_id
                fields.append('department')
            emp.save(update_fields=fields)
            log_staff_action(self.request, 'CREATE', obj, 'Transfer', employee=emp)


class ClearanceRecordViewSet(viewsets.ModelViewSet):
    queryset = ClearanceRecord.objects.select_related('exit_record', 'exit_record__employee').all()
    serializer_class = ClearanceRecordSerializer
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['exit_record', 'status']


class EmployeeExitViewSet(viewsets.ModelViewSet):
    queryset = EmployeeExit.objects.select_related('employee', 'exit_type').prefetch_related('clearances').all()
    serializer_class = EmployeeExitSerializer
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['exit_type', 'settlement_paid']
    search_fields = ['employee__employee_code', 'employee__first_name', 'employee__last_name']
    date_filter = 'last_working_date'

    @transaction.atomic
    def perform_create(self, serializer):
        exit_rec = serializer.save(approved_by=self.request.user)
        emp = exit_rec.employee
        # Deactivate, never delete: attendance, payroll, leave and documents stay.
        emp.is_active = False
        emp.working_status = 'Exited'
        emp.exit_date = exit_rec.last_working_date
        emp.save(update_fields=['is_active', 'working_status', 'exit_date', 'updated_at'])
        if exit_rec.exit_type.requires_clearance:
            for dept in ('Library', 'Finance', 'Administration', 'IT'):
                ClearanceRecord.objects.get_or_create(exit_record=exit_rec, department=dept)
        log_staff_action(self.request, 'CREATE', exit_rec, 'Exit', employee=emp)

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def restore(self, request, pk=None):
        """Undo an accidental exit: bring the employee back to the active staff unit.

        Recording an exit deactivates the employee and clears the way for
        clearance/settlement. If it was filed by mistake, deleting the exit alone
        would leave the person inactive forever, so this reverses both sides:
        the exit record (and its clearances) go away and the employee becomes
        Active again. Attendance, payroll, leave and documents are untouched.
        """
        exit_rec = self.get_object()
        emp = exit_rec.employee
        exit_rec.delete()  # clearances cascade
        emp.is_active = True
        emp.working_status = 'Active'
        emp.exit_date = None
        emp.save(update_fields=['is_active', 'working_status', 'exit_date', 'updated_at'])
        log_staff_action(self.request, 'RESTORE', emp, 'Exit', employee=emp)
        return Response({
            'detail': 'Exit undone — the employee is active again.',
            'employee': emp.pk,
            'employee_name': emp.full_name,
        })

    @action(detail=True, methods=['post'])
    def clearances(self, request, pk=None):
        exit_rec = self.get_object()
        body = request.data
        rec, _ = ClearanceRecord.objects.update_or_create(
            exit_record=exit_rec, department=body.get('department', ''),
            defaults={k: v for k, v in body.items() if k != 'department'})
        return Response(ClearanceRecordSerializer(rec).data)


class AssetViewSet(viewsets.ModelViewSet):
    queryset = Asset.objects.prefetch_related('assignments__employee').order_by('name')
    serializer_class = AssetSerializer
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['category', 'is_active']
    search_fields = ['name', 'asset_code']


class AssetAssignmentViewSet(viewsets.ModelViewSet):
    queryset = AssetAssignment.objects.select_related('asset', 'employee').all()
    serializer_class = AssetAssignmentSerializer
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['asset', 'employee', 'condition_on_assign']
    date_filter = 'assigned_date'

    def perform_create(self, serializer):
        if AssetAssignment.objects.filter(asset=serializer.validated_data['asset'],
                                          returned_date__isnull=True).exists():
            from rest_framework.exceptions import ValidationError
            raise ValidationError({'asset': 'This asset is already assigned and not returned.'})
        obj = serializer.save()
        log_staff_action(self.request, 'ASSIGN', obj, 'Asset', employee=obj.employee)

    @action(detail=True, methods=['post'])
    def return_asset(self, request, pk=None):
        a = self.get_object()
        a.returned_date = request.data.get('returned_date') or timezone.localdate()
        a.condition_on_return = request.data.get('condition_on_return', 'Good')
        a.remarks = request.data.get('remarks', a.remarks)
        a.save()
        log_staff_action(request, 'RETURN', a, 'Asset', employee=a.employee)
        return Response(AssetAssignmentSerializer(a).data)


class LeaveBalanceViewSet(viewsets.ModelViewSet):
    queryset = LeaveBalance.objects.select_related('employee', 'leave_type').order_by('leave_type__name')
    serializer_class = LeaveBalanceSerializer
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['employee', 'leave_type', 'academic_year', 'year']
