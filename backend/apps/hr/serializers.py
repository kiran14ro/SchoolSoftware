from decimal import Decimal

from rest_framework import serializers

from config.serializers import NullSafeRelatedFieldsMixin
from .models import (Department, Designation, Employee, SalaryStructure, Payslip, Allowance,
                     Deduction, LeaveType, EmployeeLeave, TeacherSubjectAssignment,
                     PaymentBatch, PaymentTransaction,
                     SalaryAdvance, StaffDeduction, PayrollDeduction, StaffLoan)


def next_employee_code(prefix=None):
    """Generate the next employee code.

    Delegates to the Staff Management service so the format is configurable and
    codes are never reused. The previous implementation only inspected the
    highest-id row, so it reissued codes that already existed whenever the ids
    and codes were out of order.
    """
    from .services import next_employee_code as _service_next_code

    if prefix is None or prefix == 'EMP':
        return _service_next_code()
    # Legacy caller-supplied prefix.
    import re
    last = 0
    for code in Employee.objects.filter(employee_code__startswith=prefix).values_list('employee_code', flat=True):
        m = re.match(r'^' + re.escape(prefix) + r'(\d+)$', code or '')
        if m:
            last = max(last, int(m.group(1)))
    return f'{prefix}{last + 1:04d}'


class DepartmentSerializer(serializers.ModelSerializer):
    employee_count = serializers.IntegerField(source='employees.count', read_only=True)

    class Meta:
        model = Department
        fields = '__all__'


class DesignationSerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(source='department.name', read_only=True)
    employee_count = serializers.IntegerField(source='employees.count', read_only=True)

    class Meta:
        model = Designation
        fields = '__all__'


class TeacherSubjectAssignmentSerializer(NullSafeRelatedFieldsMixin, serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.full_name', read_only=True)
    subject_name = serializers.CharField(source='subject.name', read_only=True)
    class_room_name = serializers.CharField(source='class_room.name', read_only=True)
    academic_year_name = serializers.CharField(source='academic_year.name', read_only=True)

    class Meta:
        model = TeacherSubjectAssignment
        fields = '__all__'


class EmployeeListSerializer(NullSafeRelatedFieldsMixin, serializers.ModelSerializer):
    department_name = serializers.CharField(source='department.name', read_only=True)
    designation_name = serializers.CharField(source='designation.name', read_only=True)
    # Needed wherever a staff member is picked from a list - "Primary Teacher ·
    # Academic" is what tells the accountant whether the person in front of
    # them is the one they mean, and the code alone does not.
    staff_type_name = serializers.CharField(source='staff_type.name', read_only=True, default=None)
    subject_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Employee
        fields = ['id', 'employee_code', 'full_name', 'first_name', 'middle_name', 'last_name',
                  'photo', 'department', 'department_name', 'designation', 'designation_name',
                  'staff_type', 'staff_type_name',
                  'phone', 'email', 'gender', 'employment_type', 'shift', 'joining_date',
                  'is_active', 'subject_count']


class EmployeeDetailSerializer(serializers.ModelSerializer):
    subject_count = serializers.IntegerField(read_only=True)
    subject_assignments = TeacherSubjectAssignmentSerializer(many=True, read_only=True)
    username = serializers.CharField(source='user.username', read_only=True, default=None)
    user_role = serializers.CharField(source='user.role', read_only=True, default=None)
    employee_code = serializers.CharField(max_length=30, required=False, allow_blank=True)
    full_name = serializers.CharField(read_only=True)
    department_name = serializers.CharField(source='department.name', read_only=True, default=None)
    designation_name = serializers.CharField(source='designation.name', read_only=True, default=None)
    staff_type_name = serializers.CharField(source='staff_type.name', read_only=True, default=None)
    reporting_manager_name = serializers.CharField(source='reporting_manager.full_name', read_only=True, default=None)
    branch_name = serializers.CharField(source='branch.name', read_only=True, default=None)

    class Meta:
        model = Employee
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at']

    def validate(self, attrs):
        code = (attrs.get('employee_code') or '').strip()
        if not code:
            attrs['employee_code'] = next_employee_code()
        else:
            qs = Employee.objects.filter(employee_code__iexact=code)
            if self.instance and self.instance.pk:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError(
                    {'employee_code': f'"{code}" code is already used by another employee.'})
        return attrs


class SalaryStructureSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.full_name', read_only=True)
    # A `source` that walks into a null relation makes DRF drop the key
    # entirely, so this field came back *missing* for the parked legacy rows that
    # have no session - which reads to the screen as `undefined` rather than
    # "no session". A blank string keeps the key present either way.
    academic_year_name = serializers.SerializerMethodField()

    class Meta:
        model = SalaryStructure
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at']

    def get_academic_year_name(self, obj):
        return obj.academic_year.name if obj.academic_year_id else ''


class PayslipSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.full_name', read_only=True)
    payslip_no = serializers.CharField(required=False, allow_blank=True)
    deduction_lines = serializers.SerializerMethodField()
    pending_deductions = serializers.SerializerMethodField()

    class Meta:
        model = Payslip
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at']

    def _lines_for(self, obj):
        # The approved lines and the held ones are asked for separately: the
        # payslip prints a total, and mixing a deduction that is not being
        # taken into that total is the exact misreading this is here to prevent.
        #
        # Split in Python from the prefetched list rather than with two filtered
        # querysets. `.exclude()`/`.filter()` cannot narrow a prefetched
        # collection - they go back to the database - so asking for them that
        # way costs two queries per slip, which is what made this list 375
        # queries for 186 rows.
        lines = list(getattr(obj, '_prefetched_objects_cache', {})
                     .get('deduction_lines', [])
                     or obj.deduction_lines.all())
        return ([ln for ln in lines if ln.status not in ('Rejected', 'Pending')],
                [ln for ln in lines if ln.status == 'Pending'])

    @staticmethod
    def _ordered(lines):
        return sorted(lines, key=lambda ln: (ln.source, ln.label))

    def get_deduction_lines(self, obj):
        approved, _pending = self._lines_for(obj)
        return [{
            'id': ln.id,
            'label': ln.label,
            'amount': str(ln.amount),
            'source': ln.source,
            'category': (ln.deduction.category if ln.deduction_id else ''),
            'account_code': (ln.deduction.account_code if ln.deduction_id else ''),
            'reason': ln.reason,
            'status': ln.status,
        } for ln in self._ordered(approved)]

    def get_pending_deductions(self, obj):
        _approved, pending = self._lines_for(obj)
        return [{
            'id': ln.id,
            'label': ln.label,
            'amount': str(ln.amount),
            'source': ln.source,
            'reason': ln.reason,
        } for ln in self._ordered(pending)]

    def _next_payslip_no(self, employee, month, year):
        # One format everywhere: payroll runs write PS-{year}{mm}-{employee_code}.
        return f'PS-{int(year)}{int(month):02d}-{employee.employee_code}'

    def _structure_amounts(self, employee):
        """This session's package for the person, falling back to any package.

        A package now belongs to an academic session, so once every session has
        one, "latest active wins" would let a carry-over run quietly pre-fill a
        payslip from last year's agreed figures. Prefer the session the request
        is running in and only fall back to a session-less row when there is
        genuinely nothing for this one.
        """
        qs = SalaryStructure.objects.filter(employee=employee, is_active=True)
        year = getattr(self.context.get('request'), 'academic_year', None)
        if year is not None:
            structure = (qs.filter(academic_year=year)
                         .order_by('-effective_from', '-id').first()
                         or qs.filter(academic_year__isnull=True)
                         .order_by('-effective_from', '-id').first())
        else:
            structure = qs.order_by('-effective_from', '-id').first()
        if not structure:
            return None
        allowances = {
            'house_rent': structure.house_rent,
            'dearness_allowance': structure.dearness_allowance,
            'transport_allowance': structure.transport_allowance,
            'medical_allowance': structure.medical_allowance,
            'education_allowance': structure.education_allowance,
        }
        allowances = {k: str(v) for k, v in allowances.items() if v}
        deductions = {
            'pf': structure.basic_salary * structure.pf_deduct_percent / 100,
            'ssf': structure.basic_salary * structure.ssf_deduct_percent / 100,
            'cit': structure.basic_salary * structure.cit_deduct_percent / 100,
            'tax': structure.basic_salary * structure.tax_deduct_percent / 100,
        }
        deductions = {k: str(round(v, 2)) for k, v in deductions.items() if v}
        bonus = structure.basic_salary * structure.bonus_percent / 100
        return {
            'salary_structure': structure,
            'basic_salary': structure.basic_salary,
            'allowances': allowances,
            'deductions': deductions,
            'total_allowances': Decimal(structure.house_rent + structure.dearness_allowance
                                        + structure.transport_allowance + structure.medical_allowance
                                        + structure.education_allowance + bonus).quantize(Decimal('0.01')),
            'total_deductions': Decimal(sum(Decimal(v) for v in deductions.values() or ['0'])).quantize(Decimal('0.01')),
            'gross_pay': structure.gross_salary,
            'net_pay': structure.net_salary,
        }

    def create(self, validated_data):
        employee = validated_data.get('employee')
        auto = self._structure_amounts(employee)
        if auto:
            for key, value in auto.items():
                validated_data.setdefault(key, value)
        if not validated_data.get('payslip_no'):
            validated_data['payslip_no'] = self._next_payslip_no(
                employee, validated_data.get('month', 1), validated_data.get('year', 0))
        if not validated_data.get('status'):
            validated_data['status'] = 'Generated'
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            validated_data.setdefault('generated_by', request.user)
        return super().create(validated_data)


class AllowanceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Allowance
        fields = '__all__'


class DeductionSerializer(serializers.ModelSerializer):
    assigned_count = serializers.IntegerField(read_only=True, required=False)

    class Meta:
        model = Deduction
        fields = '__all__'

    def validate_default_rate(self, value):
        # The screen caps this at 100 and labels it "Rate (%)". Keep the API
        # honest too: 150% of basic is not a percentage a payroll can apply.
        if value < 0 or value > 100:
            raise serializers.ValidationError('Rate must be between 0 and 100.')
        return value

    def validate_default_amount(self, value):
        if value < 0:
            raise serializers.ValidationError('Amount cannot be negative.')
        return value

    def validate(self, attrs):
        attrs = super().validate(attrs)
        instance = self.instance
        is_pct = attrs.get(
            'is_percentage', instance.is_percentage if instance else False)
        base = attrs.get(
            'calculation_base', instance.calculation_base if instance else 'fixed')
        # A percentage with "fixed" base is silently skipped by the payroll
        # engine (_base_amount returns None), so reject it at the door instead
        # of producing a payslip with a missing deduction.
        if is_pct and base == 'fixed':
            raise serializers.ValidationError({
                'calculation_base': 'Choose a salary base for a percentage deduction.',
            })
        return attrs


class StaffDeductionSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.full_name', read_only=True)
    employee_code = serializers.CharField(source='employee.employee_code', read_only=True)
    deduction_name = serializers.CharField(source='deduction.name', read_only=True)
    deduction_code = serializers.CharField(source='deduction.code', read_only=True)
    deduction_category = serializers.CharField(source='deduction.category', read_only=True)
    # Present as '' when no session is set, rather than absent - see the note on
    # SalaryStructureSerializer.
    academic_year_name = serializers.SerializerMethodField()
    created_by_name = serializers.CharField(source='created_by.full_name', read_only=True,
                                            default='')

    class Meta:
        model = StaffDeduction
        fields = ['id', 'employee', 'employee_name', 'employee_code',
                  'deduction', 'deduction_name', 'deduction_code', 'deduction_category',
                  'academic_year', 'academic_year_name', 'effective_from',
                  'is_percentage', 'amount', 'rate', 'calculation_base',
                  'is_active', 'reason', 'created_by', 'created_by_name',
                  'created_at', 'updated_at']
        read_only_fields = ['created_at', 'updated_at']

    def get_academic_year_name(self, obj):
        return obj.academic_year.name if obj.academic_year_id else ''


    def validate(self, attrs):
        """A percentage needs a rate; a fixed amount needs an amount."""
        is_pct = attrs.get('is_percentage')
        if is_pct is None:
            return attrs
        if is_pct and not Decimal(str(attrs.get('rate') or 0)):
            raise serializers.ValidationError(
                {'rate': 'Enter a percentage, e.g. 10 for 10%.'})
        if not is_pct and not Decimal(str(attrs.get('amount') or 0)):
            raise serializers.ValidationError(
                {'amount': 'Enter an amount, or switch to a percentage.'})
        return attrs


class PayrollDeductionSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.full_name', read_only=True)
    employee_code = serializers.CharField(source='employee.employee_code', read_only=True)
    deduction_code = serializers.CharField(source='deduction.code', read_only=True,
                                           default='')
    deduction_category = serializers.CharField(source='deduction.category', read_only=True,
                                               default='')
    account_code = serializers.CharField(source='deduction.account_code', read_only=True,
                                         default='')
    payslip_no = serializers.CharField(source='payslip.payslip_no', read_only=True, default='')
    approved_by_name = serializers.CharField(source='approved_by.full_name', read_only=True,
                                             default='')
    created_by_name = serializers.CharField(source='created_by.full_name', read_only=True,
                                            default='')

    class Meta:
        model = PayrollDeduction
        fields = ['id', 'payslip', 'payslip_no', 'employee', 'employee_name',
                  'employee_code', 'deduction', 'deduction_code', 'deduction_category',
                  'account_code', 'label', 'amount', 'source', 'status', 'reference',
                  'reason', 'year', 'month', 'approved_by', 'approved_by_name',
                  'approved_at', 'created_by', 'created_by_name', 'created_at']
        read_only_fields = ['created_at', 'updated_at']


class StaffLoanSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.full_name', read_only=True)
    employee_code = serializers.CharField(source='employee.employee_code', read_only=True)
    recovered = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    balance = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    created_by_name = serializers.CharField(source='created_by.full_name', read_only=True,
                                            default='')

    class Meta:
        model = StaffLoan
        fields = ['id', 'employee', 'employee_name', 'employee_code', 'principal',
                  'monthly_installment', 'total_installments', 'installments_done',
                  'recovered', 'balance', 'start_year', 'start_month',
                  'disbursed_on', 'disbursed_on_bs', 'status', 'reason', 'remarks',
                  'created_by', 'created_by_name', 'created_at', 'updated_at']
        read_only_fields = ['created_at', 'updated_at', 'installments_done']

    def validate(self, attrs):
        principal = Decimal(str(attrs.get('principal') or 0))
        if principal <= 0:
            raise serializers.ValidationError({'principal': 'Enter the amount lent.'})
        installment = Decimal(str(attrs.get('monthly_installment') or 0))
        if installment <= 0:
            raise serializers.ValidationError(
                {'monthly_installment': 'Enter the monthly installment to recover.'})
        count = int(attrs.get('total_installments') or 0)
        if count <= 0:
            raise serializers.ValidationError(
                {'total_installments': 'How many months will it be recovered over?'})
        if installment * count < principal:
            # Recovering less than was lent leaves a balance nobody ever clears,
            # which looks like an error on the ledger years later. Requiring an
            # explicit adjustment here keeps the loan honest from day one.
            raise serializers.ValidationError({
                'total_installments': f'{count} payments of {installment} is '
                                      f'{principal - installment * count} short of the '
                                      f'{principal} lent. More installments, or a '
                                      f'final installment that clears the balance, '
                                      f'is needed.'})
        if installment * count > principal:
            raise serializers.ValidationError({
                'monthly_installment': f'{count} payments of {installment} is more than '
                                       f'the {principal} lent. Shorten the schedule or '
                                       f'lower the installment.'})
        if not 1 <= int(attrs.get('start_month') or 0) <= 12:
            raise serializers.ValidationError({'start_month': 'Month must be 1-12.'})
        return attrs


class LeaveTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = LeaveType
        fields = '__all__'
        read_only_fields = ['created_at']


class EmployeeLeaveSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.full_name', read_only=True)
    leave_type_name = serializers.CharField(source='leave_type.name', read_only=True)
    end_date = serializers.DateField(required=False, allow_null=True)

    class Meta:
        model = EmployeeLeave
        fields = '__all__'
        read_only_fields = ['created_at', 'updated_at']

    def validate(self, attrs):
        start = attrs.get('start_date') or getattr(self.instance, 'start_date', None)
        end = attrs.get('end_date') or getattr(self.instance, 'end_date', None)
        if not end:
            attrs['end_date'] = start
        elif start and end < start:
            raise serializers.ValidationError({'end_date': 'End date cannot be before start date'})
        return attrs


class PaymentTransactionSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.full_name', read_only=True)
    employee_code = serializers.CharField(source='employee.employee_code', read_only=True)
    payslip_no = serializers.CharField(source='payslip.payslip_no', read_only=True)

    class Meta:
        model = PaymentTransaction
        fields = ['id', 'batch', 'payslip', 'payslip_no', 'employee', 'employee_name',
                  'employee_code', 'year', 'month', 'amount']
        read_only_fields = fields


class PaymentBatchSerializer(NullSafeRelatedFieldsMixin, serializers.ModelSerializer):
    created_by_name = serializers.CharField(source='created_by.full_name', read_only=True)
    employees = serializers.SerializerMethodField()

    class Meta:
        model = PaymentBatch
        fields = ['id', 'batch_no', 'payment_date', 'payment_date_bs', 'payment_mode',
                  'transaction_id', 'remarks', 'status', 'total_amount',
                  'employee_count', 'item_count', 'months',
                  'created_by', 'created_by_name', 'created_at', 'employees']
        read_only_fields = fields

    def get_employees(self, obj):
        """Everyone this batch paid, grouped per person.

        A batch is the accountant's action but the audit question is always
        "who got paid", and `employee_count` alone cannot answer it - a batch
        and another can both say 5 and mean completely different people. The
        transactions are already prefetched with their employee, so grouping
        them here costs no extra queries.
        """
        grouped = {}
        for t in obj.transactions.all():
            row = grouped.get(t.employee_id)
            if row is None:
                row = {
                    'id': t.employee_id,
                    'name': t.employee.full_name if t.employee else '',
                    'code': t.employee.employee_code if t.employee else '',
                    'months': [],
                    'amount': Decimal('0'),
                }
                grouped[t.employee_id] = row
            row['months'].append(t.month)
            row['amount'] += (t.amount or Decimal('0'))
        return sorted(grouped.values(), key=lambda r: r['name'])


class SalaryAdvanceSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.full_name', read_only=True)
    employee_code = serializers.CharField(source='employee.employee_code', read_only=True)
    settled_batch_no = serializers.CharField(source='settled_by_batch.batch_no', read_only=True, default='')
    created_by_name = serializers.CharField(source='created_by.full_name', read_only=True, default='')
    recovered = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    balance = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = SalaryAdvance
        fields = ['id', 'employee', 'employee_name', 'employee_code', 'amount',
                  'adjustment_month', 'adjustment_year', 'paid_date', 'paid_date_bs',
                  'payment_mode', 'transaction_id', 'remarks', 'status',
                  'monthly_recovery', 'recovery_months', 'recovered', 'balance',
                  'settled_by_batch', 'settled_batch_no', 'settled_date',
                  'created_by', 'created_by_name', 'created_at']
        read_only_fields = ['id', 'settled_by_batch', 'settled_date', 'created_by', 'created_at']
