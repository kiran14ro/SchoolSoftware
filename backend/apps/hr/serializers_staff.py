"""Serializers for the Staff Management module.

Conventions follow the rest of the project:
* `*ListSerializer` for list endpoints (narrow, cheap fields).
* `*DetailSerializer` for single objects (nested where it saves round-trips).
* Bank/salary fields are stripped by `EmployeeDetailSerializer` for users without
  the `hr.view_salary` permission - see `CanViewSalary`.
"""
from rest_framework import serializers

from .models import (
    Department, Designation, Employee, SalaryStructure, Payslip, Allowance, Deduction,
    LeaveType, EmployeeLeave, TeacherSubjectAssignment,
    StaffType, EmploymentType, Shift, EmployeeQualification,
    StaffDocumentType, EmployeeDocument, TrainingType, EmployeeTraining,
    PerformanceCriterion, PerformanceEvaluation, ContractType, EmployeeContract,
    EmployeeTransfer, ExitType, EmployeeExit, ClearanceRecord,
    Asset, AssetAssignment, LeaveBalance, HRSetting,
)
# The original employee serializers own employee_code generation and duplicate
# validation. Subclass them instead of redefining, so that behaviour is kept.
# They already carry `NullSafeRelatedFieldsMixin`; repeating it here would put
# the mixin twice in the MRO and the class would fail to be created.
from .serializers import (
    EmployeeListSerializer as _BaseEmployeeListSerializer,
    EmployeeDetailSerializer as _BaseEmployeeDetailSerializer,
)


# --------------------------------------------------------------------------- setup

class StaffTypeSerializer(serializers.ModelSerializer):
    employee_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = StaffType
        fields = ['id', 'name', 'code', 'category', 'description', 'is_active', 'created_at', 'employee_count']
        read_only_fields = ['created_at']


class EmploymentTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = EmploymentType
        fields = ['id', 'name', 'code', 'is_paid', 'is_contractual', 'description', 'is_active']


class ShiftSerializer(serializers.ModelSerializer):
    class Meta:
        model = Shift
        fields = ['id', 'name', 'code', 'start_time', 'end_time', 'late_after_minutes',
                  'half_day_minutes', 'is_active']


class StaffDocumentTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = StaffDocumentType
        fields = ['id', 'name', 'code', 'has_expiry', 'is_sensitive', 'description', 'is_active']


class TrainingTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = TrainingType
        fields = ['id', 'name', 'code', 'description', 'is_active']


class PerformanceCriterionSerializer(serializers.ModelSerializer):
    class Meta:
        model = PerformanceCriterion
        fields = ['id', 'name', 'code', 'weight', 'max_score', 'applies_to', 'description', 'is_active']


class ContractTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = ContractType
        fields = ['id', 'name', 'code', 'duration_months', 'description', 'is_active']


class ExitTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = ExitType
        fields = ['id', 'name', 'code', 'requires_clearance', 'description', 'is_active']


class HRSettingSerializer(serializers.ModelSerializer):
    # Validated here rather than trusted straight through: a custom divisor of
    # zero would make every absence calculation divide by nothing, and a slab
    # band that ends before it starts silently never matches anything. Both
    # fail quietly at payroll time, which is the worst place to find out.
    late_slab_rules = serializers.JSONField(required=False)

    class Meta:
        model = HRSetting
        fields = ['id', 'staff_id_prefix', 'staff_id_padding', 'contract_expiry_alert_days',
                  'document_expiry_alert_days', 'license_expiry_alert_days', 'allow_code_reuse',
                  'daily_salary_method', 'custom_daily_divisor', 'late_policy_mode',
                  'late_slab_rules', 'late_threshold_minutes', 'late_marks_per_absent',
                  'prevent_negative_salary', 'allow_negative_override',
                  'require_deduction_approval', 'require_loan_approval', 'updated_at']
        read_only_fields = ['updated_at']

    def validate_custom_daily_divisor(self, value):
        if value is not None and value <= 0:
            raise serializers.ValidationError(
                'The divisor must be more than zero, or one day\'s pay cannot be worked out.')
        return value

    def validate_late_threshold_minutes(self, value):
        if value is not None and not 0 <= value < 24 * 60:
            raise serializers.ValidationError(
                'Enter the school day start as minutes after midnight, 0 to 1439. 480 is 08:00.')
        return value

    def validate_late_slab_rules(self, value):
        if value in (None, ''):
            return []
        if not isinstance(value, list):
            raise serializers.ValidationError('Late bands must be a list.')
        for band in value:
            if not isinstance(band, dict):
                raise serializers.ValidationError('Each band must be an object.')
            lo = int(band.get('from_minutes') or 0)
            hi = int(band.get('to_minutes') or 0)
            if lo < 0 or hi < 0:
                raise serializers.ValidationError('Minutes cannot be negative.')
            if hi and hi < lo:
                raise serializers.ValidationError(
                    f'A band ending at {hi} starts before it begins at {lo}, so it never matches.')
            if float(band.get('amount') or 0) < 0:
                raise serializers.ValidationError('A late band cannot pay staff.')
        return value


# --------------------------------------------------------------------------- employee

class DesignationLiteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Designation
        fields = ['id', 'name', 'code']


class DepartmentLiteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = ['id', 'name', 'code']


class StaffTypeLiteSerializer(serializers.ModelSerializer):
    class Meta:
        model = StaffType
        fields = ['id', 'name', 'code', 'category']


SENSITIVE_EMPLOYEE_FIELDS = [
    'bank_name', 'bank_branch', 'bank_account_no', 'bank_account_holder', 'bank_account_type',
    'pan_no', 'pf_no', 'ssf_no', 'cit_no', 'salary', 'net_salary',
]


class EmployeeListSerializer(_BaseEmployeeListSerializer):
    """Adds the staff-type columns the directory needs, on top of the original
    list serializer (which already handles employee_code generation)."""
    staff_type_name = serializers.CharField(source='staff_type.name', read_only=True, default='')
    staff_type_category = serializers.CharField(source='staff_type.category', read_only=True, default='')

    class Meta(_BaseEmployeeListSerializer.Meta):
        fields = _BaseEmployeeListSerializer.Meta.fields + [
            'staff_type', 'staff_type_name', 'staff_type_category', 'working_status', 'branch',
        ]


class EmployeeDetailSerializer(_BaseEmployeeDetailSerializer):
    """Adds computed fields and strips salary/bank data for users without the
    `hr.view_salary` permission."""
    is_teaching = serializers.BooleanField(read_only=True)
    staff_type_name = serializers.CharField(source='staff_type.name', read_only=True, default='')
    staff_type_category = serializers.CharField(source='staff_type.category', read_only=True, default='')
    branch_name = serializers.CharField(source='branch.name', read_only=True, default='')
    reporting_manager_name = serializers.CharField(source='reporting_manager.full_name', read_only=True, default='')
    current_salary = serializers.SerializerMethodField()
    document_count = serializers.SerializerMethodField()

    def get_current_salary(self, obj):
        """This session's package, so a profile does not show last year's pay.

        Falls back to a session-less row for legacy structures, and to the
        newest row of any session when the request carries no session at all.
        """
        qs = obj.salary_structures.filter(is_active=True)
        year = getattr(getattr(self.context.get('request'), 'academic_year', None), 'id', None)
        if year is not None:
            s = (qs.filter(academic_year_id=year).order_by('-effective_from', '-id').first()
                 or qs.filter(academic_year__isnull=True).order_by('-effective_from', '-id').first())
        else:
            s = qs.order_by('-effective_from', '-id').first()
        return {
            'basic_salary': s.basic_salary,
            'gross_salary': s.gross_salary,
            'net_salary': s.net_salary,
            'effective_from': s.effective_from,
            'academic_year': s.academic_year.name if s and s.academic_year_id else '',
        } if s else None

    def get_document_count(self, obj):
        return obj.documents.count()

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if not _can_view_sensitive(self.context.get('request')):
            for f in SENSITIVE_EMPLOYEE_FIELDS:
                data.pop(f, None)
            # Drop the key entirely rather than nulling it, so the response
            # doesn't even reveal whether a salary structure exists.
            data.pop('current_salary', None)
        return data


def _can_view_sensitive(request):
    """Salary / bank / PAN / SSF / CIT data is for HR, Accountant and Admin only.

    The gate lives here, on the serializer, so no response can leak these fields
    regardless of which endpoint is called.
    """
    if not request or not getattr(request, 'user', None) or not request.user.is_authenticated:
        return False
    user = request.user
    if getattr(user, 'is_superuser', False):
        return True
    if getattr(user, 'role', '') in ('ADMIN', 'ACCOUNTANT', 'HR'):
        return True
    # Also honour an explicit grant through the project's own RBAC tables,
    # because User.has_permission (not has_perm) is the custom hook here.
    try:
        return user.user_roles.filter(role__permissions__codename='view_salary').exists()
    except Exception:
        return False


# --------------------------------------------------------------------------- children

class EmployeeQualificationSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.full_name', read_only=True)

    class Meta:
        model = EmployeeQualification
        fields = ['id', 'employee', 'employee_name', 'qualification', 'board_university', 'institution',
                  'major_subject', 'passed_year', 'division_gpa', 'certificate_no', 'document',
                  'remarks', 'created_at']
        read_only_fields = ['created_at']


class EmployeeDocumentSerializer(serializers.ModelSerializer):
    document_type_name = serializers.CharField(source='document_type.name', read_only=True)
    uploaded_by_name = serializers.CharField(source='uploaded_by.full_name', read_only=True, default='')
    is_expired = serializers.SerializerMethodField()
    is_expiring_soon = serializers.SerializerMethodField()

    class Meta:
        model = EmployeeDocument
        fields = ['id', 'employee', 'document_type', 'document_type_name', 'document_number',
                  'issue_date', 'issue_date_bs', 'expiry_date', 'expiry_date_bs', 'issuing_authority',
                  'file', 'remarks', 'uploaded_by', 'uploaded_by_name', 'uploaded_at',
                  'is_expired', 'is_expiring_soon']
        read_only_fields = ['uploaded_at', 'uploaded_by']

    def _alert_days(self):
        return HRSetting.load().document_expiry_alert_days

    def get_is_expired(self, obj):
        from django.utils import timezone
        return bool(obj.expiry_date and obj.expiry_date < timezone.localdate())

    def get_is_expiring_soon(self, obj):
        from datetime import timedelta
        from django.utils import timezone
        if not obj.expiry_date:
            return False
        today = timezone.localdate()
        return today <= obj.expiry_date <= today + timedelta(days=self._alert_days())


class EmployeeTrainingSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.full_name', read_only=True)
    training_type_name = serializers.CharField(source='training_type.name', read_only=True, default='')

    class Meta:
        model = EmployeeTraining
        fields = ['id', 'employee', 'employee_name', 'training_type', 'training_type_name', 'name',
                  'organizer', 'trainer', 'location', 'start_date', 'end_date', 'duration_hours',
                  'certificate', 'remarks', 'created_at']
        read_only_fields = ['created_at']


class PerformanceEvaluationSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.full_name', read_only=True)
    evaluator_name = serializers.CharField(source='evaluator.full_name', read_only=True, default='')
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True, default='')

    class Meta:
        model = PerformanceEvaluation
        fields = ['id', 'employee', 'employee_name', 'academic_year', 'academic_year_name', 'period',
                  'evaluator', 'evaluator_name', 'scores', 'overall_score', 'remarks',
                  'recommendations', 'next_evaluation_date', 'created_at', 'updated_at']
        read_only_fields = ['created_at', 'updated_at', 'evaluator']


class EmployeeContractSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.full_name', read_only=True)
    contract_type_name = serializers.CharField(source='contract_type.name', read_only=True, default='')
    days_to_expiry = serializers.SerializerMethodField()

    class Meta:
        model = EmployeeContract
        fields = ['id', 'employee', 'employee_name', 'contract_type', 'contract_type_name',
                  'contract_number', 'start_date', 'start_date_bs', 'end_date', 'end_date_bs',
                  'salary', 'terms', 'attachment', 'is_renewed', 'days_to_expiry', 'created_at']
        read_only_fields = ['created_at']

    def get_days_to_expiry(self, obj):
        from django.utils import timezone
        return (obj.end_date - timezone.localdate()).days

    def validate(self, attrs):
        s, e = attrs.get('start_date'), attrs.get('end_date')
        if s and e and e < s:
            raise serializers.ValidationError({'end_date': 'Contract end date cannot be before the start date.'})
        return attrs


class EmployeeTransferSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.full_name', read_only=True)
    previous_designation_name = serializers.CharField(source='previous_designation.name', read_only=True, default='')
    new_designation_name = serializers.CharField(source='new_designation.name', read_only=True, default='')
    previous_department_name = serializers.CharField(source='previous_department.name', read_only=True, default='')
    new_department_name = serializers.CharField(source='new_department.name', read_only=True, default='')

    class Meta:
        model = EmployeeTransfer
        fields = ['id', 'employee', 'employee_name', 'transfer_type', 'previous_designation',
                  'previous_designation_name', 'new_designation', 'new_designation_name',
                  'previous_department', 'previous_department_name', 'new_department',
                  'new_department_name', 'effective_date', 'effective_date_bs', 'reason',
                  'approved_by', 'remarks', 'created_at']
        read_only_fields = ['created_at', 'approved_by']


class ClearanceRecordSerializer(serializers.ModelSerializer):
    class Meta:
        model = ClearanceRecord
        fields = ['id', 'exit_record', 'department', 'responsible_person', 'status',
                  'cleared_date', 'remarks']


class EmployeeExitSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.full_name', read_only=True)
    employee_code = serializers.CharField(source='employee.employee_code', read_only=True)
    exit_type_name = serializers.CharField(source='exit_type.name', read_only=True)
    requires_clearance = serializers.BooleanField(source='exit_type.requires_clearance', read_only=True)
    clearances = ClearanceRecordSerializer(many=True, read_only=True)

    class Meta:
        model = EmployeeExit
        fields = ['id', 'employee', 'employee_name', 'employee_code', 'exit_type', 'exit_type_name',
                  'requires_clearance', 'last_working_date', 'last_working_date_bs', 'notice_date',
                  'reason', 'final_settlement', 'settlement_paid', 'remarks',
                  'clearances', 'created_at']
        read_only_fields = ['created_at', 'approved_by']


class AssetSerializer(serializers.ModelSerializer):
    assigned_to = serializers.SerializerMethodField()
    is_assigned = serializers.SerializerMethodField()

    class Meta:
        model = Asset
        fields = ['id', 'name', 'asset_code', 'category', 'description', 'is_active',
                  'assigned_to', 'is_assigned', 'created_at']
        read_only_fields = ['created_at']

    def _open_assignment(self, obj):
        return next((a for a in obj.assignments.all() if a.returned_date is None), None)

    def get_assigned_to(self, obj):
        a = self._open_assignment(obj)
        return f'{a.employee.full_name} ({a.employee.employee_code})' if a else ''

    def get_is_assigned(self, obj):
        return self._open_assignment(obj) is not None


class AssetAssignmentSerializer(serializers.ModelSerializer):
    asset_name = serializers.CharField(source='asset.name', read_only=True)
    asset_code = serializers.CharField(source='asset.asset_code', read_only=True)
    employee_name = serializers.CharField(source='employee.full_name', read_only=True)
    employee_code = serializers.CharField(source='employee.employee_code', read_only=True)

    class Meta:
        model = AssetAssignment
        fields = ['id', 'asset', 'asset_name', 'asset_code', 'employee', 'employee_name',
                  'employee_code', 'assigned_date', 'condition_on_assign', 'expected_return_date',
                  'returned_date', 'condition_on_return', 'remarks', 'created_at']
        read_only_fields = ['created_at']


class LeaveBalanceSerializer(serializers.ModelSerializer):
    leave_type_name = serializers.CharField(source='leave_type.name', read_only=True)
    remaining_days = serializers.DecimalField(max_digits=8, decimal_places=2, read_only=True)

    class Meta:
        model = LeaveBalance
        fields = ['id', 'employee', 'leave_type', 'leave_type_name', 'academic_year', 'year',
                  'entitled_days', 'carried_forward', 'used_days', 'pending_days',
                  'remaining_days', 'updated_at']
        read_only_fields = ['updated_at']


# --------------------------------------------------------------------------- dashboards

class StaffDashboardSerializer(serializers.Serializer):
    """Shape of the aggregate payload - the real work happens in the view so no
    table is ever downloaded just to be counted in the browser."""
    total_staff = serializers.IntegerField()
    active_staff = serializers.IntegerField()
    inactive_staff = serializers.IntegerField()
    teaching_staff = serializers.IntegerField()
    non_teaching_staff = serializers.IntegerField()
    male_staff = serializers.IntegerField()
    female_staff = serializers.IntegerField()
    on_leave_today = serializers.IntegerField()
    present_today = serializers.IntegerField()
    absent_today = serializers.IntegerField()
    late_today = serializers.IntegerField()
    joining_this_month = serializers.IntegerField()
    leaving_this_month = serializers.IntegerField()
    by_department = serializers.ListField()
    by_designation = serializers.ListField()
    by_employment_type = serializers.ListField()
    by_gender = serializers.ListField()
    attendance_summary = serializers.ListField()
    leave_summary = serializers.ListField()
    monthly_joining_leaving = serializers.ListField()
    salary_summary = serializers.DictField()
    birthdays_today = serializers.ListField()
    birthdays_week = serializers.ListField()
    anniversaries = serializers.ListField()
    expiring_documents = serializers.ListField()
    expiring_contracts = serializers.ListField()
