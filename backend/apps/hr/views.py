import datetime
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.db.models import Count
from django.utils import timezone
from nepali_date_converter import english_to_nepali_converter
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated

from .permissions import IsAdminOrAccountant
from .bsdate import bs_now, month_name
from rest_framework.response import Response

from . import deduction_engine
from .models import (Department, Designation, Employee, SalaryStructure, Payslip, Allowance,
                     Deduction, LeaveType, EmployeeLeave, TeacherSubjectAssignment,
                     PaymentBatch, PaymentTransaction,
                     SalaryAdvance, PayrollDeduction, StaffDeduction, StaffLoan,
                     HRSetting)
from .serializers import (
    DepartmentSerializer,
    DesignationSerializer,
    EmployeeListSerializer,
    EmployeeDetailSerializer,
    SalaryStructureSerializer,
    PayslipSerializer,
    AllowanceSerializer,
    DeductionSerializer,
    LeaveTypeSerializer,
    EmployeeLeaveSerializer,
    TeacherSubjectAssignmentSerializer,
    PaymentBatchSerializer,
    PaymentTransactionSerializer,
    SalaryAdvanceSerializer,
    StaffDeductionSerializer,
    PayrollDeductionSerializer,
    StaffLoanSerializer,
)


def target_academic_year(request, params):
    """Explicit ?academic_year= id, else the current session from middleware.

    Payroll used to be locked to the single `is_current` year, so figures from
    another session could never be previewed or compared. The two other package
    actions (roll_over / create_missing) already accept a year, so the run
    screens now do too.
    """
    from apps.students.models import AcademicYear

    raw = params.get('academic_year')
    if raw in (None, '', 0, '0'):
        return getattr(request, 'academic_year', None)
    try:
        return AcademicYear.objects.get(id=int(raw))
    except (AcademicYear.DoesNotExist, TypeError, ValueError):
        raise ValidationError({'academic_year': 'Pick a valid academic session.'})


def employee_category(employee):
    """Teaching / Non-Teaching classification for payroll scope filters.

    `StaffType.category` is the proper source, but older staff records can have
    no staff type assigned. Falling back to the designation keeps those teachers
    in the Teaching bucket instead of silently dropping out of a scoped run.
    """
    staff_type = getattr(employee, 'staff_type', None)
    if staff_type and getattr(staff_type, 'category', ''):
        return staff_type.category
    designation = getattr(employee, 'designation', None)
    name = (getattr(designation, 'name', '') or '').lower()
    if any(word in name for word in (
        'teacher', 'principal', 'coordinator', 'lecturer', 'professor', 'head',
    )):
        return 'Teaching'
    return 'Non-Teaching'


class DepartmentViewSet(viewsets.ModelViewSet):
    queryset = Department.objects.annotate(employee_count=Count('employees')).all()
    serializer_class = DepartmentSerializer
    permission_classes = [IsAdminOrAccountant]
    search_fields = ['name', 'code']
    filterset_fields = ['is_active']


class DesignationViewSet(viewsets.ModelViewSet):
    queryset = Designation.objects.select_related('department').annotate(
        employee_count=Count('employees')).all()
    serializer_class = DesignationSerializer
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['department', 'is_active']
    search_fields = ['name', 'grade']


class EmployeeViewSet(viewsets.ModelViewSet):
    queryset = Employee.objects.all()
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['department', 'designation', 'employment_type', 'shift', 'gender', 'is_active']
    search_fields = ['employee_code', 'first_name', 'middle_name', 'last_name', 'phone', 'email',
                     'department__name', 'designation__name']

    def get_queryset(self):
        # Superseded by the viewset of the same name in `views_staff`, which is
        # the one `urls.py` routes `employees` to. Kept in step so that a change
        # here is not mistaken for a change to the live one.
        return (Employee.objects
                .select_related('department', 'designation', 'user')
                .prefetch_related('subject_assignments__subject', 'subject_assignments__class_room')
                .annotate(subject_count=Count('subject_assignments'))
                .order_by('employee_code'))


    def get_serializer_class(self):
        if self.action == 'list':
            return EmployeeListSerializer
        return EmployeeDetailSerializer

    @action(detail=True, methods=['get'])
    def subjects(self, request, pk=None):
        employee = self.get_object()
        rows = employee.subject_assignments.select_related('subject', 'class_room', 'academic_year').all()
        return Response(TeacherSubjectAssignmentSerializer(rows, many=True).data)


class TeacherSubjectAssignmentViewSet(viewsets.ModelViewSet):
    queryset = TeacherSubjectAssignment.objects.all()
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['employee', 'subject', 'class_room', 'academic_year', 'is_active']
    search_fields = ['employee__first_name', 'employee__last_name', 'employee__employee_code',
                     'subject__name']

    def get_queryset(self):
        return TeacherSubjectAssignment.objects.select_related(
            'employee', 'subject', 'class_room', 'academic_year').all()

    serializer_class = TeacherSubjectAssignmentSerializer


def _bulk_delete(request, model, label_field, extra_qs=None):
    """Delete several rows of `model` in one transaction.

    Shared by the payroll config lists so bulk delete behaves identically on
    every one of them: one transaction, a snapshot of what went away so the UI
    can confirm it, and no silent partial deletes.
    """
    ids = request.data.get('ids')
    if isinstance(ids, str):
        ids = [x for x in ids.split(',') if x.strip()]
    ids = [int(i) for i in ids] if ids else []
    if not ids:
        raise ValidationError({'ids': 'Tick the rows to delete first.'})

    qs = (extra_qs if extra_qs is not None else model.objects.all()).filter(id__in=ids)
    rows = list(qs)
    if not rows:
        return Response({
            'deleted_count': 0, 'deleted': [],
            'detail': 'No matching rows - nothing was deleted.',
        })

    # `Employee.full_name` is a Python property, not a column, so it cannot be
    # read with values(). Use each row's related object that is already loaded.
    def name_of(obj):
        return str(getattr(obj, label_field, '') or '')

    snapshot = [{'id': o.id, 'name': name_of(o)} for o in rows]

    with transaction.atomic():
        model.objects.filter(id__in=ids).delete()

    return Response({
        'deleted_count': len(snapshot),
        'deleted': snapshot,
    })


class SalaryStructureViewSet(viewsets.ModelViewSet):
    """A staff member's pay package, scoped to one academic session.

    A package belongs to a session, not to the staff record: when the school
    moves to 2084/85 every staff member needs their own row for that session,
    carrying the agreed figures across, rather than last session's row being
    quietly edited and its payslips left pointing at figures that no longer
    match. `roll_over` does that copy.
    """
    queryset = SalaryStructure.objects.select_related('employee', 'academic_year').all()
    serializer_class = SalaryStructureSerializer
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['employee', 'academic_year', 'is_active']
    search_fields = ['employee__first_name', 'employee__last_name', 'employee__employee_code']

    def get_queryset(self):
        """Narrow to the requested session, else the current one.

        Same rule as FeeStructureViewSet: an explicit ?academic_year= wins so a
        colleague can compare two sessions, and a school with no session marked
        current still sees everything rather than an empty page.
        """
        qs = super().get_queryset()
        if not self.request.query_params.get('academic_year'):
            year = getattr(self.request, 'academic_year', None)
            if year:
                qs = qs.filter(academic_year=year)
        return qs

    @staticmethod
    def _restate_after_save(structure, academic_year=None):
        """Push the new package onto this person's unpaid payslips.

        `Paid` slips are never touched — the money already left, the ledger is
        closed. Only `Draft` and `Generated` (unpaid) slips are recalculated, so
        editing a package immediately fixes the run screen, the outstanding view
        and the register without the accountant having to remember to delete
        and regenerate.

        Returns the number of slips updated. Safe to call before the structure
        row is persisted (for create) — the in-memory instance already carries
        the new figures.
        """
        from apps.hr.views import PayslipViewSet
        return PayslipViewSet._restate_unpaid(
            structure.employee, structure,
            structure.effective_from.year if structure.effective_from else None,
            academic_year=academic_year,
        )

    def perform_create(self, serializer):
        structure = serializer.save()
        self._restate_after_save(
            structure, academic_year=getattr(self.request, 'academic_year', None))
        self._fill_payslips_for(structure)

    def perform_update(self, serializer):
        structure = serializer.save()
        self._restate_after_save(
            structure, academic_year=getattr(self.request, 'academic_year', None))
        self._fill_payslips_for(structure)

    def _fill_payslips_for(self, structure):
        """Write this person's missing payslips, so a salary follows through.

        A salary is typed in once, here. Every other view of it - the payslip,
        the printed slip, the register, the run screen - is derived from the
        payslip, so a structure with no payslip behind it left the teacher
        invisible to payroll and nobody knew why.

        Opt-in, because a payslip is a real document and a principal may want to
        agree a salary before it appears anywhere: send `fill_payslips=1`. Only
        months with no payslip at all are written, and existing ones were
        already restated by the caller. Never allowed to fail the save itself.
        """
        if str(self.request.data.get('fill_payslips', '')).lower() not in ('1', 'true', 'yes'):
            return
        if not structure.employee.is_active:
            return

        from .views import PayslipViewSet as _PV
        try:
            _PV().fill_for_employee(
                self.request, structure.employee, structure, structure.academic_year)
        except Exception:
            # Never let an optional convenience fail the save the accountant
            # actually asked for. The bulk screen reports the gap instead.
            return

    @action(detail=False, methods=['post', 'delete'])
    def bulk_delete(self, request):
        return _bulk_delete(
            request, SalaryStructure, 'employee__full_name',
            extra_qs=SalaryStructure.objects.select_related('employee'))

    @action(detail=False, methods=['post'])
    def roll_over(self, request):
        """Carry this session's pay packages into another session.

        Copies every package that already exists in the source session into the
        target one, same figures, effective from the target session's start
        date. Idempotent - a staff member who already has a package in the
        target is counted as `skipped` rather than being overwritten, because
        this session's numbers may already have been negotiated.

        Staff with no package in the source session are simply absent from the
        new one; that is reported so the accountant knows who still needs a
        package rather than finding out at payroll time.
        """
        from apps.students.models import AcademicYear

        data = request.data or {}
        src = AcademicYear.objects.filter(id=data.get('from_academic_year')).first()
        dst = AcademicYear.objects.filter(id=data.get('to_academic_year')).first()
        if not src or not dst:
            raise ValidationError({
                'academic_year': 'Pick both a session to copy from and a session to copy into.',
            })
        if src.id == dst.id:
            raise ValidationError({'to_academic_year': 'That is the same session you are copying from.'})

        bump = Decimal(str(data.get('basic_increment_percent') or 0))
        overwrite = str(data.get('overwrite') or '').lower() in ('1', 'true', 'yes')

        fields = [
            'basic_salary', 'house_rent', 'dearness_allowance', 'transport_allowance',
            'medical_allowance', 'education_allowance', 'bonus_percent',
            'pf_deduct_percent', 'ssf_deduct_percent', 'cit_deduct_percent',
            'tax_deduct_percent',
        ]

        created, updated, skipped = [], [], []
        src_qs = (SalaryStructure.objects
                  .filter(academic_year=src)
                  .select_related('employee')
                  .order_by('employee__employee_code', '-effective_from', '-id'))
        # Only the newest active package per person should propagate.
        seen = set()
        for old in src_qs:
            if old.employee_id in seen:
                continue
            if not old.is_active:
                continue
            seen.add(old.employee_id)

            existing = SalaryStructure.objects.filter(
                employee_id=old.employee_id, academic_year=dst).first()
            if existing and not overwrite:
                skipped.append({'employee': old.employee.full_name,
                                'employee_code': old.employee.employee_code,
                                'reason': 'already has a package in that session'})
                continue

            values = {f: getattr(old, f) for f in fields}
            if bump:
                values['basic_salary'] = (values['basic_salary'] * (1 + bump / 100)).quantize(Decimal('0.01'))
            gross = (values['basic_salary'] + values['house_rent'] + values['dearness_allowance']
                     + values['transport_allowance'] + values['medical_allowance']
                     + values['education_allowance']
                     + values['basic_salary'] * values['bonus_percent'] / 100)
            ded = (values['basic_salary']
                   * (values['pf_deduct_percent'] + values['ssf_deduct_percent']
                      + values['cit_deduct_percent'] + values['tax_deduct_percent']) / 100)
            values.update({
                'gross_salary': gross.quantize(Decimal('0.01')),
                'total_deductions': ded.quantize(Decimal('0.01')),
                'net_salary': (gross - ded).quantize(Decimal('0.01')),
                'effective_from': dst.start_date,
                'effective_from_bs': dst.start_date_bs,
                'is_active': True,
            })

            if existing:
                for f, v in values.items():
                    setattr(existing, f, v)
                existing.save()
                updated.append({'employee': old.employee.full_name,
                                'employee_code': old.employee.employee_code})
            else:
                SalaryStructure.objects.create(
                    employee=old.employee, academic_year=dst, **values)
                created.append({'employee': old.employee.full_name,
                                'employee_code': old.employee.employee_code})

        without_package = [
            {'employee': e.full_name, 'employee_code': e.employee_code}
            for e in Employee.objects.filter(is_active=True)
            .exclude(id__in=SalaryStructure.objects.filter(academic_year=src).values('employee_id'))
            .order_by('employee_code')
        ]

        return Response({
            'from_academic_year': src.name,
            'to_academic_year': dst.name,
            'created_count': len(created),
            'updated_count': len(updated),
            'skipped_count': len(skipped),
            'created': created,
            'updated': updated,
            'skipped': skipped,
            'staff_without_package': without_package,
            'detail': (f"Carried {len(created) + len(updated)} package(s) from {src.name} to {dst.name}"
                       + (f", {len(skipped)} skipped (already set up)." if skipped else ".")),
        })

    @action(detail=False, methods=['post'])
    def create_missing(self, request):
        """Give every active staff member without a package this session one,
        all from the same template.

        `roll_over` only helps people who had a package last session. The gap it
        leaves - a new teacher, a guard promoted from the canteen - is exactly
        the group payroll then skips without explanation. Entering one package
        at a time for that group is the same copy-paste that leaves the next
        person behind, so this fills the whole gap in one request.

        Never overwrites. Anyone who already has a package in the target session
        is reported as skipped, because their figures may have been negotiated.
        Everything it writes shares one set of numbers, so it is a starting
        point to edit rather than a finished set of agreements - the response
        names who it wrote so none of that is a surprise at payroll time.
        """
        from apps.students.models import AcademicYear

        data = request.data or {}
        year = AcademicYear.objects.filter(id=data.get('academic_year')).first() \
            or getattr(request, 'academic_year', None)
        if not year:
            raise ValidationError({
                'academic_year': 'No session to add to. Pick one, or mark a session as current.',
            })

        try:
            basic = Decimal(str(data.get('basic_salary') or 0))
        except (TypeError, ValueError, ArithmeticError):
            raise ValidationError({'basic_salary': 'Enter the basic salary as a number.'})
        if basic <= 0:
            raise ValidationError({'basic_salary': 'Enter the basic salary. Zero would pay nobody.'})

        def num(key):
            try:
                return Decimal(str(data.get(key) or 0))
            except (TypeError, ValueError, ArithmeticError):
                raise ValidationError({key: 'Enter a number.'})

        template = {
            'basic_salary': basic,
            'house_rent': num('house_rent'),
            'dearness_allowance': num('dearness_allowance'),
            'transport_allowance': num('transport_allowance'),
            'medical_allowance': num('medical_allowance'),
            'education_allowance': num('education_allowance'),
            'bonus_percent': num('bonus_percent'),
            'pf_deduct_percent': num('pf_deduct_percent'),
            'ssf_deduct_percent': num('ssf_deduct_percent'),
            'cit_deduct_percent': num('cit_deduct_percent'),
            'tax_deduct_percent': num('tax_deduct_percent'),
        }

        effective = data.get('effective_from') or year.start_date
        try:
            effective = datetime.date.fromisoformat(str(effective))
        except ValueError:
            raise ValidationError({'effective_from': 'Use a YYYY-MM-DD date.'})

        qs = Employee.objects.filter(is_active=True)
        only = data.get('employee_ids')
        if isinstance(only, list) and only:
            qs = qs.filter(id__in=only)

        have = set(SalaryStructure.objects
                   .filter(academic_year=year)
                   .values_list('employee_id', flat=True))
        missing = [e for e in qs.order_by('employee_code') if e.id not in have]

        created, skipped = [], []
        with transaction.atomic():
            for emp in missing:
                gross = (template['basic_salary'] + template['house_rent']
                         + template['dearness_allowance'] + template['transport_allowance']
                         + template['medical_allowance'] + template['education_allowance']
                         + template['basic_salary'] * template['bonus_percent'] / 100)
                ded = (template['basic_salary']
                       * (template['pf_deduct_percent'] + template['ssf_deduct_percent']
                          + template['cit_deduct_percent'] + template['tax_deduct_percent']) / 100)
                try:
                    SalaryStructure.objects.create(
                        employee=emp, academic_year=year,
                        effective_from=effective,
                        effective_from_bs=str(english_to_nepali_converter(
                            effective.year, effective.month, effective.day)),
                        gross_salary=gross.quantize(Decimal('0.01')),
                        total_deductions=ded.quantize(Decimal('0.01')),
                        net_salary=(gross - ded).quantize(Decimal('0.01')),
                        is_active=True, **template)
                except IntegrityError:
                    # unique_together(employee, academic_year) - two clicks raced.
                    skipped.append({'employee': emp.full_name,
                                    'employee_code': emp.employee_code,
                                    'reason': 'already has a package in that session'})
                    continue
                created.append({'employee': emp.full_name, 'employee_code': emp.employee_code})

        return Response({
            'academic_year': year.name,
            'created_count': len(created),
            'created': created,
            'skipped_count': len(skipped),
            'skipped': skipped,
            'detail': (f"Created {len(created)} package(s) in {year.name}."
                       + (' Edit each one - they all start from the same template.'
                          if created else '')),
            # A salary only counts once a payslip exists for it. Creating the
            # package is half the job, so the payslips are written here unless
            # the caller says otherwise - otherwise the teacher is set up and
            # still silently skipped by payroll.
            **self._pay_forward(request, [e for e in missing], year),
        })

    def _pay_forward(self, request, employees, academic_year):
        """Generate payslips for freshly created structures, unless refused.

        Returns a small dict to merge into the response so the front end can say
        what happened without a second round trip.
        """
        if not employees:
            return {}
        if str(request.data.get('generate_payslips', '1')).lower() in ('0', 'false', 'no'):
            return {'payslips_created': 0, 'payslips_skipped': True}

        structures = SalaryStructure.objects.filter(
            academic_year=academic_year,
            employee_id__in=[e.id for e in employees],
        ).select_related('employee')
        total = 0
        for s in structures:
            try:
                total += len(PayslipViewSet().fill_for_employee(
                    request, s.employee, s, academic_year))
            except Exception:
                # One person's deductions must not cost the others their
                # packages; the payslips tab reports the gap.
                continue
        return {'payslips_created': total}


class PayslipViewSet(viewsets.ModelViewSet):
    # `deduction_lines__deduction` is prefetched because the serializer reads
    # them per row. Without it this list was 375 queries for 186 slips - two per
    # slip, one for the approved lines and one for the held ones - which is the
    # textbook N+1 and made opening the payslips tab take half a second on a
    # dataset this size.
    queryset = Payslip.objects.select_related(
        'employee', 'salary_structure', 'generated_by'
    ).prefetch_related('deduction_lines__deduction').all()
    serializer_class = PayslipSerializer
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['status', 'year', 'month', 'employee']
    search_fields = ['payslip_no', 'employee__first_name', 'employee__last_name',
                     'employee__employee_code']

    # ------------------------------------------------------------------
    # Deleting a paid payslip would quietly rewrite the payroll history.
    #
    # `PaymentTransaction.payslip` is `on_delete=CASCADE`, so removing a payslip
    # also removes the row that records the money leaving the bank. Nothing warns
    # about it, and it was not a hypothetical: deleting one month's slip pulled
    # its line out of the payment batch, so /payroll/batches stopped listing that
    # person while the batch header still carried the old total, and the
    # outstanding report went back to calling the month unpaid - which is the
    # shape of a school paying the same salary twice.
    #
    # So a payslip that money has settled against is not deletable by accident.
    # It *is* deletable on purpose: the accountant sometimes has to correct a
    # run that was posted against the wrong month, and a rule they cannot
    # override is a rule they work around. `force` is that override - the screen
    # states the loss plainly, and the batch totals are rebuilt below so the
    # report does not keep quoting a figure that is no longer there.
    # ------------------------------------------------------------------
    @staticmethod
    def _forced(request):
        """Whether the caller explicitly accepted losing the payment record."""
        raw = request.data.get('force') if hasattr(request, 'data') and request.data else None
        if raw is None:
            raw = request.query_params.get('force')
        return str(raw or '').strip().lower() in ('1', 'true', 'yes', 'on')

    def _guard_paid_slips(self, payslips, force=False):
        if force:
            return []
        blocked = [p for p in payslips if self._is_settled(p)]
        if not blocked:
            return []
        lines = [f'{p.payslip_no} ({p.employee.full_name if p.employee else "?"} — {month_name(p.month)} {p.year})'
                 for p in blocked[:8]]
        more = f' and {len(blocked) - 8} more' if len(blocked) > 8 else ''
        raise ValidationError({
            'detail': (
                f'{len(blocked)} payslip(s) have already been paid and cannot be deleted: '
                f'{"; ".join(lines)}{more}. A paid month is part of the salary record — '
                'reprint the slip, or reverse the payment batch first.'
            ),
        })

    @staticmethod
    def _is_settled(payslip):
        return (payslip.status or '').lower() == 'paid' or payslip.payments.exists()

    def _rebuild_batches(self, payslip_ids):
        """Re-add the cached totals of any batch that just lost a row.

        `PaymentBatch.total_amount` / `employee_count` / `item_count` are
        snapshots taken when the run was paid, so deleting a settled payslip
        cascades its `PaymentTransaction` away and leaves the header quoting
        money that is no longer in the batch. Without this the batches page
        shows a total that disagrees with its own list of people.
        """
        if not payslip_ids:
            return
        batch_ids = set(
            PaymentTransaction.objects.filter(payslip_id__in=list(payslip_ids))
            .values_list('batch_id', flat=True)
        )
        for batch in PaymentBatch.objects.filter(id__in=batch_ids):
            rows = batch.transactions.all()
            batch.total_amount = sum((row.amount for row in rows), Decimal('0'))
            batch.employee_count = rows.values('employee_id').distinct().count()
            batch.item_count = rows.count()
            batch.save(update_fields=['total_amount', 'employee_count', 'item_count'])

    def destroy(self, request, *args, **kwargs):
        payslip = self.get_object()
        self._guard_paid_slips([payslip], force=self._forced(request))
        self._rebuild_batches([payslip.id])
        return super().destroy(request, *args, **kwargs)

    def perform_destroy(self, instance):
        # `destroy` already guarded and rebuilt; this only runs if some other
        # route calls the instance straight.
        self._guard_paid_slips([instance])
        instance.delete()

    @action(detail=True, methods=['post'])
    def correct(self, request, pk=None):
        """Fix a payslip whose figures were worked out wrongly.

        The important part is that the money side follows the slip: when the
        month has already been paid, its `PaymentTransaction` is restated to the
        new net and the cached batch totals are rebuilt. Otherwise the ledger,
        the batch report and the teacher's bill would quote three different
        amounts for the same month. Every change is appended to `remarks` and
        written to the audit log — a salary figure is never quietly overwritten.
        """
        slip = self.get_object()
        data = request.data

        def amount(key, default=None):
            raw = data.get(key, default)
            if raw in (None, ''):
                return None
            try:
                return Decimal(str(raw))
            except (ValueError, TypeError):
                raise ValidationError({key: 'Enter a valid amount.'})

        gross = amount('gross_pay')
        deductions = amount('total_deductions')
        net = amount('net_pay')
        reason = str(data.get('reason') or '').strip()
        if gross is None or deductions is None:
            raise ValidationError({'detail': 'gross_pay and total_deductions are required.'})
        if not reason:
            raise ValidationError({'reason': 'Say why the salary is being corrected.'})
        if gross < 0 or deductions < 0 or deductions > gross:
            raise ValidationError({'detail': 'Amounts must be positive and deductions cannot exceed gross.'})
        if net is None:
            net = gross - deductions
        if net < 0:
            raise ValidationError({'net_pay': 'Net pay cannot be negative.'})

        before = {
            'gross_pay': str(slip.gross_pay),
            'total_deductions': str(slip.total_deductions),
            'net_pay': str(slip.net_pay),
        }
        txn = slip.payments.select_related('batch').first()
        batch = txn.batch if txn else None
        who = getattr(getattr(request, 'user', None), 'username', '') or 'system'
        when = timezone.localdate().isoformat()
        note = (f'[{when} · {who}] Salary corrected: gross {before["gross_pay"]} → {gross}, '
                f'deductions {before["total_deductions"]} → {deductions}, '
                f'net {before["net_pay"]} → {net}. Reason: {reason}')

        with transaction.atomic():
            slip.gross_pay = gross
            slip.total_deductions = deductions
            slip.net_pay = net
            slip.remarks = f'{slip.remarks}\n{note}' if slip.remarks else note
            slip.save(update_fields=['gross_pay', 'total_deductions', 'net_pay', 'remarks', 'updated_at'])
            if txn:
                txn.amount = net
                txn.save(update_fields=['amount'])
                self._rebuild_batches([slip.id])

        try:
            from apps.audit_log.services import record_audit
            record_audit(
                user=request.user, action='CORRECT', module='HR',
                model_name='Payslip', record_type='Payslip', object_id=str(slip.id),
                object_repr=f'{slip.payslip_no} · {slip.employee.full_name} ({month_name(slip.month)} {slip.year})',
                changes={
                    'gross_pay': {'from': before['gross_pay'], 'to': str(gross)},
                    'total_deductions': {'from': before['total_deductions'], 'to': str(deductions)},
                    'net_pay': {'from': before['net_pay'], 'to': str(net)},
                },
                before_data=before,
                after_data={'gross_pay': str(gross), 'total_deductions': str(deductions),
                            'net_pay': str(net), 'reason': reason},
                description=note, request=request,
            )
        except Exception:
            pass  # An audit failure must not undo a salary correction.

        voucher = self._post_correction_voucher(request, slip, Decimal(before['net_pay']), net, batch)
        slip.refresh_from_db()
        return Response({
            'payslip': PayslipSerializer(slip).data,
            'batch_id': batch.id if batch else None,
            'batch_total': str(batch.total_amount) if batch else None,
            'voucher': voucher,
            'note': note,
        })

    @staticmethod
    def _post_correction_voucher(request, slip, old_net, new_net, batch):
        """Book the difference when an already-paid month is corrected."""
        delta = new_net - old_net
        if not batch or delta == 0:
            return None
        try:
            from apps.accounting.models import ChartOfAccount, Voucher, VoucherItem
            from apps.accounting.services import next_voucher_no, post_voucher, VoucherValidationError

            payable = ChartOfAccount.objects.filter(code='21300', is_active=True).first()
            cash = ChartOfAccount.objects.filter(
                code=_salary_payment_account(batch), is_active=True).first()
            if not payable or not cash or payable.id == cash.id:
                return None
            debit_account, credit_account = (payable, cash) if delta > 0 else (cash, payable)
            value = abs(delta)
            voucher = Voucher(
                voucher_no=next_voucher_no(), voucher_type='Journal',
                date=batch.payment_date or timezone.localdate(),
                date_bs=batch.payment_date_bs or '',
                description=f'Salary correction {slip.payslip_no} — {batch.batch_no}',
                ref_no=batch.batch_no,
                created_by=getattr(request, 'user', None),
            )
            voucher.save()
            VoucherItem.objects.bulk_create([
                VoucherItem(voucher=voucher, account_id=debit_account.id,
                            debit=value, credit=Decimal('0.00'),
                            narration=f'Correction of net salary {slip.payslip_no}'),
                VoucherItem(voucher=voucher, account_id=credit_account.id,
                            debit=Decimal('0.00'), credit=value,
                            narration=f'Correction of salary payment {slip.payslip_no}'),
            ])
            try:
                post_voucher(voucher, approved_by=getattr(request, 'user', None))
            except VoucherValidationError:
                pass  # Closed period → left as a visible draft.
            voucher.refresh_from_db()
            return {'voucher_no': voucher.voucher_no, 'status': voucher.status, 'amount': str(value)}
        except Exception:
            return None

    def _active_structures(self, employee_ids, academic_year=None):
        """`_active_structure` for a whole staff, from one query.

        The same preference order as the single-person version, resolved per
        person from a single load. The per-person version spent up to three
        queries per teacher before it settled on a structure, so a screen
        covering the whole school spent most of its time asking the database a
        question it had already answered for the previous teacher.

        Rows arrive pre-sorted, so the first row seen at the winning tier *is*
        the answer the chained `.first()` calls would have given.
        """
        ids = [i for i in employee_ids if i]
        if not ids:
            return {}
        if academic_year is None:
            academic_year = getattr(getattr(self, 'request', None), 'academic_year', None)
        want = getattr(academic_year, 'id', academic_year)

        rows = SalaryStructure.objects.filter(
            employee_id__in=ids, is_active=True).order_by('-effective_from', '-id')

        def tier(r):
            if academic_year is not None and r.academic_year_id != want:
                if r.academic_year_id is not None:
                    return 9  # another session's package, never a candidate
            has_figures = (r.gross_salary or 0) > 0
            if academic_year is None:
                return 1 if has_figures else 2
            if r.academic_year_id == want:
                return 1 if has_figures else 2
            return 3 if has_figures else 4  # never assigned to a session

        best = {}
        for r in rows:
            t = tier(r)
            if t == 9:
                continue
            seen = best.get(r.employee_id)
            if seen is None or t < seen[0]:
                best[r.employee_id] = (t, r)
        return {eid: s for eid, (_t, s) in best.items()}

    def _active_structure(self, employee_id, academic_year=None):
        """The salary structure a payroll run should use for this person.

        A staff member can end up with several rows marked active - an
        imported sheet alongside a hand-made one, or a draft left switched on.
        Picking blindly by date is how a 0.00 structure wins and a whole month
        gets generated as zero, so prefer one that actually carries figures
        and only fall back to the rest if that is genuinely all there is.

        Scoped to the session where one is known. Once a package exists for
        every session, "newest active" is no longer enough: without this filter
        a carry-over run would leave both sessions' rows active and a person
        could be paid last year's agreed salary by a date tie.
        """
        return self._active_structures([employee_id], academic_year).get(employee_id)

    def _periods(self, request):
        """Resolve the payroll periods being run.

        Accepts either a single `month` or a `months` list, so one request can
        catch up a whole quarter. Every month is validated - a stray 0 or 99 would
        otherwise silently create payslips nobody can find again.
        """
        bs_year, bs_month = bs_now()
        year = int(request.data.get('year') or bs_year)
        if not 2000 <= year <= bs_year + 1:
            raise ValidationError({'year': f'Year must be between 2000 and {bs_year + 1}.'})

        raw = request.data.get('months')
        if raw in (None, ''):
            months = [int(request.data.get('month') or bs_month)]
        elif isinstance(raw, str):
            months = [int(x) for x in raw.split(',') if x.strip()]
        else:
            months = [int(x) for x in raw]

        months = sorted(set(months))
        if not months:
            raise ValidationError({'months': 'Pick at least one month.'})
        bad = [m for m in months if not 1 <= m <= 12]
        if bad:
            raise ValidationError({
                'months': f"Month must be between 1 and 12 (got {', '.join(map(str, bad))})."
            })
        return year, months

    def _build(self, employee, structure, year, month, mark_paid,
               academic_year=None, created_by=None, precomputed=None):
        """Create one payslip from the employee's active salary structure.

        Deductions are worked out by `deduction_engine` and stored as individual
        `PayrollDeduction` lines, with the same figures mirrored into the
        payslip's `deductions` JSON so the printed slip, the register and any
        later re-run all read one set of numbers.

        Previously this wrote the *percentages* into that JSON field, which is
        why the stored dict could never be printed and every consumer had to
        recompute the amounts from the structure. It now writes money.

        `precomputed` accepts the `(lines, warnings)` a caller already worked out
        for this month. `generate` has to compute them anyway, to decide whether
        a negative net should stop the run, and then used to throw that result
        away and have them worked out a second time here - so a twelve-month run
        paid for the engine twice over, about 5,500 queries where 2,800 would do.
        """
        from .deduction_engine import (as_dict_by_label, compute,
                                       split_by_signoff, total_of)

        basic = deduction_engine.q(structure.basic_salary)
        total_allowances = deduction_engine.q(
            structure.gross_salary - structure.basic_salary)
        gross = deduction_engine.q(structure.gross_salary)

        if precomputed is not None:
            lines, warnings = precomputed
        else:
            lines, _proposed, warnings = compute(
                employee, structure, year, month,
                academic_year=academic_year,
                basic=basic, total_allowances=total_allowances, gross=gross,
            )

        # A line this school wants signed off is written down but not charged.
        # Charging it here would print a take-home figure the employee never
        # receives, and the slip would silently change the day it is approved.
        settings_row = HRSetting.load()
        charged, held, held_notes = split_by_signoff(lines, settings_row)
        warnings = list(warnings) + held_notes
        total_deductions = total_of(charged)

        net, blocked = deduction_engine.check_net(gross, total_deductions)
        if blocked:
            raise ValidationError({
                'deductions': f'{employee.full_name}: {blocked}',
            })

        payslip = Payslip.objects.create(
            employee=employee,
            salary_structure=structure,
            payslip_no=f'PS-{year}{month:02d}-{employee.employee_code}',
            year=year, month=month,
            basic_salary=basic,
            allowances={
                'House Rent': float(structure.house_rent),
                'Dearness': float(structure.dearness_allowance),
                'Transport': float(structure.transport_allowance),
                'Medical': float(structure.medical_allowance),
                'Education': float(structure.education_allowance),
            },
            deductions=as_dict_by_label(charged),
            total_allowances=total_allowances,
            total_deductions=total_deductions,
            gross_pay=gross,
            net_pay=net,
            status='Paid' if mark_paid else 'Generated',
            payment_date=timezone.localdate() if mark_paid else None,
        )

        self._write_deduction_lines(payslip, employee, year, month,
                                    charged + held, settings_row, created_by)

        # A loan that just cleared, or an advance that just ran out, should say
        # so on this run rather than on some later one.
        deduction_engine.sync_recovery_progress(charged, warnings)

        if warnings:
            payslip.remarks = (payslip.remarks + '\n' if payslip.remarks else '') + \
                ' | '.join(warnings)[:500]
            payslip.save(update_fields=['remarks'])

        return payslip

    @staticmethod
    def _write_deduction_lines(payslip, employee, year, month, lines,
                               settings_row, created_by):
        """Persist this month's deduction lines onto a payslip.

        Lines the accountant entered before the month was run (a fine, a
        one-off recovery) are already in the database with no payslip. They are
        *claimed* here rather than copied, so re-running a month can never
        double-charge a deduction that was typed in by hand.
        """
        existing = {
            (row.source, row.label, row.reference): row
            for row in PayrollDeduction.objects.filter(
                employee=employee, year=year, month=month, payslip__isnull=True)
        }
        # Anything still unclaimed belongs to this month even if the engine did
        # not reproduce it, so attach it and keep it visible on the slip.
        for row in existing.values():
            row.payslip = payslip
            row.save(update_fields=['payslip'])

        to_create, touched = [], []
        for ln in lines:
            held = deduction_engine.needs_signoff(ln['source'], settings_row)
            status = deduction_engine.approval_status(ln['source'], held)
            row = existing.get((ln['source'], ln['label'], ln['reference']))
            if row is None:
                to_create.append(PayrollDeduction(
                    payslip=payslip, employee=employee,
                    deduction_id=ln['deduction'], label=ln['label'],
                    amount=ln['amount'], source=ln['source'], reason=ln['reason'],
                    reference=ln['reference'], year=year, month=month,
                    status=status, created_by=created_by,
                    approved_by=None if held else created_by,
                    approved_at=None if held else timezone.localtime(),
                ))
                continue
            # A line the accountant typed in may have no catalogue row behind
            # it, and that is legitimate - the field is nullable precisely so a
            # one-off can exist on its own. Skipping such lines here would leave
            # a pending fine marked Approved, and it would then be deducted
            # without anyone ever having signed it.
            if ln['deduction']:
                row.deduction_id = ln['deduction']
            row.amount = ln['amount']
            row.reason = ln['reason']
            row.status = status
            if not held:
                row.approved_by = created_by
                row.approved_at = timezone.localtime()
            touched.append(row)

        if to_create:
            PayrollDeduction.objects.bulk_create(to_create)
        if touched:
            PayrollDeduction.objects.bulk_update(
                touched, ['deduction', 'amount', 'reason', 'status',
                          'approved_by', 'approved_at'])

    @staticmethod
    def _restate_unpaid(employee, structure, year, academic_year=None):
        """Re-state one person's unpaid payslips after their salary package changes.

        `Paid` slips are never touched — the money already left, the ledger is
        closed. Only `Draft` and `Generated` (unpaid) slips are recalculated, so
        editing a package immediately fixes the run screen, the outstanding view
        and the register without the accountant having to remember to delete
        and regenerate.

        A month with a cancelled payslip is left alone so it doesn't silently
        reappear. The employee's `salary_structure` FK and deduction lines are
        both updated in place so the new package propagates through payroll.

        Returns the number of slips updated.
        """
        from .deduction_engine import (as_dict_by_label, compute,
                                       split_by_signoff, total_of, check_net)

        settings_row = HRSetting.load()
        basic = deduction_engine.q(structure.basic_salary)
        total_allowances = deduction_engine.q(
            structure.gross_salary - structure.basic_salary)
        gross = deduction_engine.q(structure.gross_salary)

        updated = 0
        for slip in Payslip.objects.filter(
                employee=employee, status__in=('Draft', 'Generated')).select_related(
                'salary_structure'):
            lines, _proposed, _warnings = compute(
                employee, structure, slip.year, slip.month,
                academic_year=academic_year,
                basic=basic, total_allowances=total_allowances, gross=gross,
            )
            charged, _held, _notes = split_by_signoff(lines, settings_row)
            total_deductions = total_of(charged)
            net, blocked = check_net(gross, total_deductions)
            if blocked:
                # Leave the old figure in place rather than storing a negative net.
                continue

            slip.salary_structure = structure
            slip.basic_salary = basic
            slip.allowances = {
                'House Rent': float(structure.house_rent),
                'Dearness': float(structure.dearness_allowance),
                'Transport': float(structure.transport_allowance),
                'Medical': float(structure.medical_allowance),
                'Education': float(structure.education_allowance),
            }
            slip.deductions = as_dict_by_label(charged)
            slip.total_allowances = total_allowances
            slip.total_deductions = total_deductions
            slip.gross_pay = gross
            slip.net_pay = net
            slip.save(update_fields=[
                'salary_structure', 'basic_salary', 'allowances', 'deductions',
                'total_allowances', 'total_deductions', 'gross_pay', 'net_pay',
            ])
            PayslipViewSet._write_deduction_lines(
                slip, employee, slip.year, slip.month,
                charged + _held, settings_row, None)
            updated += 1

        return updated

    @action(detail=False, methods=['get'])
    def preview(self, request):
        """What a run for the requested month(s) would produce, without writing.

        The page calls this on every change so the accountant sees the whole
        bill, who is already paid and who has no salary structure before
        committing. `months` is optional and accepts a comma-separated list.
        """
        bs_year, bs_month = bs_now()
        year = int(request.query_params.get('year') or bs_year)
        raw = request.query_params.get('months')
        if raw:
            months = sorted({int(x) for x in str(raw).split(',') if x.strip()})
        else:
            months = [int(request.query_params.get('month') or bs_month)]
        bad = [m for m in months if not 1 <= m <= 12]
        if bad:
            raise ValidationError({'months': f'Month must be between 1 and 12 (got {bad}).'})
        academic_year = target_academic_year(request, request.query_params)

        staff = Employee.objects.filter(is_active=True).select_related(
            'staff_type', 'department', 'designation')
        active = {}
        for e in staff:
            s = self._active_structure(e.id, academic_year)
            if s:
                active[e.id] = s
        # (employee_id, month) -> payslip, so each month is judged separately.
        existing = {
            (p.employee_id, p.month): p
            for p in Payslip.objects.filter(year=year, month__in=months)
        }

        rows, missing = [], []
        settings_row = HRSetting.load()
        for e in staff:
            s = active.get(e.id)
            if not s:
                missing.append({
                    'employee_id': e.id, 'employee_code': e.employee_code,
                    'name': e.full_name,
                    'staff_type': e.staff_type.name if e.staff_type else (e.designation.name if e.designation_id else ''),
                    'category': employee_category(e),
                    'department': e.department.name if e.department else '',
                })
                continue
            done = [m for m in months if (e.id, m) in existing]
            row = {
                'employee_id': e.id, 'employee_code': e.employee_code,
                'name': e.full_name,
                'staff_type': e.staff_type.name if e.staff_type else (e.designation.name if e.designation_id else ''),
                'category': employee_category(e),
                'department': e.department.name if e.department else '',
                'already_generated': len(done) == len(months),
                'done_months': done,
                'payslip_id': existing.get((e.id, months[0]), None) and existing[(e.id, months[0])].id,
                'payslip_status': existing.get((e.id, months[0]), None) and existing[(e.id, months[0])].status,
            }
            # `gross` comes from the projection, on the same basis as `net` - see
            # `_projected_months`. It is deliberately not set here, or the two
            # would be quoted for different periods.
            row.update(self._projected_months(
                e, s, year, [m for m in months if m not in done],
                settings_row, academic_year))
            rows.append(row)

        n = len(months)
        # Each row already covers every month this person will be paid for, so
        # the header is a plain sum. Multiplying one month out by `n` - which is
        # what this used to do - only matched when nothing was blocked and no
        # month had already been run, and quietly overstated a catch-up run.
        return Response({
            'year': year, 'month': months[0], 'months': months, 'month_count': n,
            'staff_count': staff.count(),
            'rows': rows,
            'missing_structure': missing,
            'already_generated': sum(1 for r in rows if r['already_generated']),
            'to_generate': sum(n - len(r['done_months']) for r in rows),
            'total_gross': sum((r['gross'] for r in rows), Decimal('0')),
            'total_net': sum((r['net'] for r in rows), Decimal('0')),
            'total_deductions': sum((r['deductions'] for r in rows), Decimal('0')),
        })

    @staticmethod
    def _projected_months(employee, structure, year, months, settings_row, academic_year):
        """What `generate` would produce for this person over these months.

        The preview used to read `SalaryStructure.net_salary` and
        `total_deductions` - figures cached on the package long before the
        deduction engine existed. They know nothing about this person's
        attendance, their loan, a fine someone typed in this morning, or a
        deduction sitting in someone's approval queue, so the run screen
        confidently quoted a number the actual run was not going to produce.

        This calls the same engine `generate` calls, split the same way, so what
        the screen shows and what gets written cannot disagree.
        """
        from .deduction_engine import compute, split_by_signoff, total_of

        gross = deduction_engine.q(structure.gross_salary)
        basic = deduction_engine.q(structure.basic_salary)
        allowances = deduction_engine.q(gross - basic)

        # The package's own `net_salary` / `total_deductions` describe whatever
        # period they were last written for - a set of figures cached long before
        # the deduction engine existed. Adding this month's projection on top of
        # them would count two different months. So when there are months to
        # generate, they stand alone; the cached pair is only shown for someone
        # who has nothing left to run.
        if not months:
            return {
                'net': deduction_engine.q(structure.net_salary),
                'deductions': deduction_engine.q(structure.total_deductions),
                'gross': gross,
                'projected_months': 0,
                'blocked_months': [],
                'pending_deductions': [],
            }

        net = deduction_engine.q(0)
        deductions = deduction_engine.q(0)
        blocked = []
        pending = []
        worked = 0

        for m in months:
            lines, _proposed, _notes = compute(
                employee, structure, year, m,
                academic_year=academic_year,
                basic=basic, total_allowances=allowances, gross=gross,
            )
            charged, held, _warn = split_by_signoff(lines, settings_row)
            month_deductions = total_of(charged)
            month_net, why = deduction_engine.check_net(gross, month_deductions)
            if why and settings_row.prevent_negative_salary:
                blocked.append({'month': m, 'reason': why,
                                'would_be_net': month_net,
                                'total_deductions': month_deductions})
                continue
            worked += 1
            deductions += month_deductions
            net += month_net
            pending.extend({'month': m, 'label': ln['label'],
                            'amount': ln['amount']} for ln in held)

        # A fine typed in before the month was run is already sitting on the
        # person's record as Pending, so the engine never returns it and it is
        # not on the run - but the person reading this screen needs to know it
        # exists, because approving it will change the figure afterwards. Read
        # straight off the records the approval screen reads.
        for line in PayrollDeduction.objects.filter(
                employee=employee, year=year, month__in=months,
                status='Pending').select_related('deduction'):
            if any(p['label'] == line.label and p['month'] == line.month
                   for p in pending):
                continue
            pending.append({'month': line.month, 'label': line.label,
                            'amount': deduction_engine.q(line.amount),
                            'already_recorded': True})

        return {
            'net': deduction_engine.q(net),
            'deductions': deduction_engine.q(deductions),
            # Gross for the same period the net covers, on the same basis. It is
            # worked out here rather than in the caller from the monthly figure,
            # because a person with nothing left to generate has to fall back to
            # the same single-month basis their net does - and multiplying the
            # header by `projected_months` alone left Gross at zero beside a net
            # of a million, which is not a figure anyone can reconcile.
            'gross': deduction_engine.q(gross * worked),
            'projected_months': worked,
            'blocked_months': blocked,
            'pending_deductions': pending,
        }

    def _write_slips(self, request, staff, structures, year, months, mark_paid,
                     already, settings_row, academic_year, override_negative=False):
        """Build every payslip that is missing from `staff` for `months`.

        The one place a month gets turned into money. `generate` calls it for
        the months the accountant picked; `generate_missing` calls it for every
        elapsed month there is a gap in. They used to be two copies of this loop,
        and the copies drifted - which is how a "skip anyone already paid" rule
        came to exist in one and not the other.
        """
        created, skipped, no_structure, blocked, warnings = [], [], [], [], []
        for e in staff:
            s = structures.get(e.id)
            if not s:
                no_structure.append({'employee_code': e.employee_code, 'name': e.full_name})
                continue
            for m in months:
                if (e.id, m) in already:
                    skipped.append({'employee_code': e.employee_code, 'name': e.full_name, 'month': m})
                    continue

                # Work the figures out before writing anything, so one person's
                # bad deductions cannot leave half a month generated. The guard
                # uses the same charged-only total `_build` will write, so the
                # check and the payslip can never disagree - and the result is
                # handed to `_build` rather than recomputed there.
                lines, _proposed, w = deduction_engine.compute(
                    e, s, year, m, academic_year=academic_year,
                    basic=s.basic_salary,
                    total_allowances=s.gross_salary - s.basic_salary,
                    gross=s.gross_salary,
                )
                charged, _held, _notes = deduction_engine.split_by_signoff(
                    lines, settings_row)
                total_deductions = deduction_engine.total_of(charged)
                net, why = deduction_engine.check_net(s.gross_salary, total_deductions)
                if why and settings_row.prevent_negative_salary and not override_negative:
                    blocked.append({
                        'employee_code': e.employee_code, 'name': e.full_name,
                        'month': m, 'reason': why,
                        'gross': deduction_engine.q(s.gross_salary),
                        'total_deductions': total_deductions,
                        'would_be_net': net,
                    })
                    continue
                if why:
                    warnings.append(f'{e.full_name} month {m}: {why} — allowed by override')

                slip = self._build(
                    e, s, year, m, mark_paid,
                    academic_year=academic_year,
                    created_by=request.user if request.user.is_authenticated else None,
                    precomputed=(lines, w),
                )
                pending_now = list(PayrollDeduction.objects.filter(
                    payslip=slip, status='Pending'))
                created.append({
                    'id': slip.id, 'employee_code': e.employee_code, 'name': e.full_name,
                    'month': m, 'gross': Decimal(slip.gross_pay),
                    'deductions': Decimal(slip.total_deductions),
                    'net': Decimal(slip.net_pay), 'status': slip.status,
                    # Named separately so the run tells the accountant what is
                    # waiting on sign-off instead of quietly under-deducting.
                    'pending_deductions': [
                        {'label': p.label, 'amount': p.amount} for p in pending_now],
                    'deduction_lines': [
                        {'label': ln['label'], 'amount': ln['amount'],
                         'source': ln['source'],
                         'status': (next((p.status for p in pending_now
                                          if p.label == ln['label']), 'Approved'))}
                        for ln in lines
                    ],
                })
                warnings.extend(f'{e.full_name} month {m}: {x}' for x in w)
        return created, skipped, no_structure, blocked, warnings

    @action(detail=False, methods=['get'])
    def paid_months(self, request):
        """Which BS months of a year are already fully paid.

        A month is closed only when every payroll-eligible person has a slip for
        it and every one of those slips is Paid. A partly paid month stays open
        so the remainder can still be generated/settled.
        """
        bs_year_now, _bs_month_now = bs_now()
        year = int(request.query_params.get('year') or bs_year_now)
        academic_year = target_academic_year(request, request.query_params)
        eligible = set(self._active_structures(
            list(Employee.objects.filter(is_active=True).values_list('id', flat=True)),
            academic_year,
        ))
        slips = Payslip.objects.filter(year=year, employee_id__in=eligible)
        months = {}
        for m in range(1, 13):
            rows = slips.filter(month=m)
            total = rows.count()
            paid = rows.filter(status='Paid').count()
            months[str(m)] = {
                'eligible': len(eligible), 'total': total, 'paid': paid,
                'all_paid': bool(eligible) and total == len(eligible) and paid == total,
            }
        return Response({
            'year': year,
            'months': months,
            'paid_months': [m for m in range(1, 13) if months[str(m)]['all_paid']],
        })

    @action(detail=False, methods=['post'])
    def generate(self, request):
        """Run payroll for one or more months.

        Skips anyone who already has a payslip for a given month, so re-running
        never double-pays. `mark_paid` is opt-in: generate first, pay after the
        finance desk has actually released the money.
        """
        year, months = self._periods(request)
        mark_paid = str(request.data.get('mark_paid', '')).lower() in ('1', 'true', 'yes')
        only = request.data.get('employee_ids')
        override_negative = str(
            request.data.get('allow_negative_salary', '')).lower() in ('1', 'true', 'yes')
        settings_row = HRSetting.load()
        academic_year = target_academic_year(request, request.data)

        qs = Employee.objects.filter(is_active=True)
        if only:
            qs = qs.filter(id__in=only)
        staff = list(qs)

        # Both of these used to be asked one person-month at a time: the
        # structure lookup could spend three queries per teacher, and the
        # "does this month already exist" test was a round trip of its own for
        # every cell. A whole-school run paid for hundreds of queries to learn
        # things one query answers.
        structures = self._active_structures(
            [e.id for e in staff], academic_year)
        already = set(Payslip.objects.filter(
            year=year, month__in=months,
            employee_id__in=[e.id for e in staff]
        ).values_list('employee_id', 'month'))

        created, skipped, no_structure, blocked, warnings = self._write_slips(
            request, staff, structures, year, months, mark_paid,
            already, settings_row, academic_year, override_negative)

        return Response({
            'year': year, 'month': months[0], 'months': months, 'mark_paid': mark_paid,
            'created': created, 'skipped': skipped, 'no_structure': no_structure,
            'blocked': blocked, 'warnings': warnings,
            'created_count': len(created), 'blocked_count': len(blocked),
            'total_net': sum((Decimal(c['net']) for c in created), Decimal('0')),
            'total_deductions': sum((Decimal(c['deductions']) for c in created), Decimal('0')),
        })

    def fill_for_employee(self, request, employee, structure, academic_year=None):
        """Write one person's missing payslips for the session they belong to.

        The single-employee half of `generate_missing`, called when a salary
        structure is saved so the figure follows straight through to the payslip
        instead of stopping at the structure. The BS year comes off the
        structure's effective date, because that is the year the school agreed
        the figures for - not today's.
        """
        bs_year_now, bs_month_now = bs_now()
        eff = structure.effective_from
        try:
            year = int(str(english_to_nepali_converter(eff.year, eff.month, eff.day)).split('/')[-1])
        except Exception:
            year = bs_year_now

        base = bs_month_now if year == bs_year_now else (12 if year < bs_year_now else 0)
        months = list(range(1, base + 1))
        if not months:
            return []
        already_months = set(Payslip.objects.filter(
            year=year, month__in=months, employee=employee
        ).values_list('month', flat=True))
        gap = [m for m in months if m not in already_months]
        if not gap:
            return []

        created, _skipped, _no, _blocked, _warn = self._write_slips(
            request, [employee], {employee.id: structure}, year, gap, False,
            set(), HRSetting.load(), academic_year, override_negative=False)
        return created

    @action(detail=False, methods=['get', 'post'])
    def generate_missing(self, request):
        """Create every payslip the school owes and does not have yet.

        A salary is entered once, in the salary structure. Everything after that
        - the payslip, the printed slip, the register, the run screen - is
        derived from it, so it ought to follow automatically. It did not: a
        structure could exist with no payslip behind it, and payroll then
        quietly skipped that person. Filling those gaps meant knowing which
        teacher-months were missing and naming them by hand.

        This walks every elapsed BS month of the session, and for each active
        staff member with an active structure writes the months that have no
        payslip. Existing payslips are never touched, so it is safe to run after
        any change and safe to run twice. `dry_run` counts without writing.
        """
        bs_year_now, bs_month_now = bs_now()
        year = int(request.data.get('year') or request.query_params.get('year') or bs_year_now)
        if not 2000 <= year <= bs_year_now + 1:
            raise ValidationError({'year': f'Year must be between 2000 and {bs_year_now + 1}.'})

        # The school has not worked through a month that has not happened, so
        # the school is not owed it. Same rule the backlog screen uses.
        base = bs_month_now if year == bs_year_now else (12 if year < bs_year_now else 0)
        months = list(range(1, base + 1))
        if not months:
            raise ValidationError({
                'year': f'No months of BS {year} have been worked through yet.',
            })

        settings_row = HRSetting.load()
        academic_year = target_academic_year(
            request, {**request.query_params, **request.data})
        qs = Employee.objects.filter(is_active=True)
        only = request.data.get('employee_ids') or request.query_params.get('employee_ids')
        if only:
            try:
                only = [int(x) for x in str(only).split(',') if x.strip()]
            except ValueError:
                raise ValidationError({'employee_ids': 'Use a list of numbers.'})
            qs = qs.filter(id__in=only)
        staff = list(qs)

        structures = self._active_structures([e.id for e in staff], academic_year)
        already = set(Payslip.objects.filter(
            year=year, month__in=months, employee_id__in=[e.id for e in staff]
        ).values_list('employee_id', 'month'))

        gaps = [
            {'employee_code': e.employee_code, 'name': e.full_name, 'month': m}
            for e in staff if e.id in structures
            for m in months if (e.id, m) not in already
        ]
        without = [{'employee_code': e.employee_code, 'name': e.full_name}
                   for e in staff if e.id not in structures]

        if request.method == 'GET' or str(
                request.data.get('dry_run', '')).lower() in ('1', 'true', 'yes'):
            return Response({
                'year': year, 'months': months, 'dry_run': True,
                'gap_count': len(gaps), 'gaps': gaps,
                'staff_without_structure': without,
                'detail': (f'{len(gaps)} payslip(s) would be created for '
                           f'{len({g["employee_code"] for g in gaps})} staff '
                           f'across {len(months)} month(s).'),
            })

        if str(request.data.get('allow_negative_salary', '')).lower() in ('1', 'true', 'yes'):
            override_negative = True
        else:
            override_negative = False
        created, skipped, no_structure, blocked, warnings = self._write_slips(
            request, staff, structures, year, months, False,
            already, settings_row, academic_year, override_negative)

        span = (f'month {months[0]}' if len(months) == 1
                else f'months {months[0]}–{months[-1]}')
        return Response({
            'year': year, 'months': months, 'dry_run': False,
            'created': created, 'skipped': skipped, 'no_structure': no_structure,
            'blocked': blocked, 'warnings': warnings,
            'created_count': len(created), 'blocked_count': len(blocked),
            'total_net': sum((Decimal(c['net']) for c in created), Decimal('0')),
            'total_deductions': sum((Decimal(c['deductions']) for c in created), Decimal('0')),
            'detail': (f'Created {len(created)} payslip(s) for BS {year} '
                       f'({span}).'
                       + (f' {len(no_structure)} staff have no salary structure.' if no_structure else '')
                       + (f' {len(blocked)} blocked.' if blocked else '')),
        })

    @action(detail=False, methods=['get'])
    def outstanding(self, request):
        """The salary backlog as a staff-by-month matrix.

        Salary gets paid a month late all the time, so the accountant needs to
        see every month a teacher is owed at once - not one month at a time.
        Each cell carries the payslip id so paying is a matter of sending the
        ticked ids back, and cells that are already settled come back flagged
        rather than hidden, so the gap is visible instead of surprising.
        """
        bs_year_now, bs_month_now = bs_now()
        try:
            year = int(request.query_params.get('year') or bs_year_now)
        except (TypeError, ValueError):
            raise ValidationError({'year': 'Year must be a number.'})
        if not 2000 <= year <= bs_year_now + 1:
            raise ValidationError({'year': f'Year must be between 2000 and {bs_year_now + 1}.'})

        raw = request.query_params.get('months')
        upto_current = str(request.query_params.get('upto_current', '')).lower() in ('1', 'true', 'yes')
        allow_advance = str(request.query_params.get('allow_advance', '')).lower() in ('1', 'true', 'yes')
        include_draft = str(request.query_params.get('include_draft', '')).lower() in ('1', 'true', 'yes')

        if raw in (None, ''):
            # A payroll screen should not wave a year of salary the school has
            # not worked through yet. Default to elapsed months, and let the
            # caller widen it explicitly.
            if upto_current:
                base = bs_month_now if year == bs_year_now else (
                    12 if year < bs_year_now else 0)
                months = list(range(1, base + 1))
            else:
                months = list(range(1, 13))
            # Asking for advance salary means the accountant intends to reach
            # the months that have not happened yet. Widening "up to today" to
            # "up to today plus the rest of the year" is what makes the toggle
            # reveal those columns - otherwise it only unlocks months that were
            # already on screen and looks like it did nothing.
            if allow_advance:
                months = list(range(1, 13))
        else:
            months = sorted({int(x) for x in str(raw).split(',') if x.strip()})
        bad = [m for m in months if not 1 <= m <= 12]
        if bad:
            raise ValidationError({'months': f"Month must be 1-12 (got {', '.join(map(str, bad))})."})

        # A month is payable once it has actually arrived, unless the school has
        # deliberately switched on advance salary.
        this_month = bs_month_now if year == bs_year_now else (12 if year < bs_year_now else 0)
        future = [m for m in months if m > this_month] if not allow_advance else []
        payable = [m for m in months if m not in future]

        # An advance is money already handed over for a month that has not been
        # worked yet, so the school still needs to see that month. Pull it into
        # the range rather than hiding the advance behind a "current month only"
        # filter - otherwise the advance looks like it vanished.
        advance_months = sorted(
            SalaryAdvance.objects.filter(adjustment_year=year, status='Pending')
            .values_list('adjustment_month', flat=True).distinct()
        )
        added_for_advance = [m for m in advance_months if m not in months]
        if added_for_advance:
            months = sorted(set(months) | set(added_for_advance))
            future = [m for m in months if m > this_month] if not allow_advance else []
            payable = [m for m in months if m not in future]

        adv_by_month = {}
        for a in SalaryAdvance.objects.filter(adjustment_year=year).select_related('employee'):
            adv_by_month.setdefault(a.adjustment_month, []).append(a)

        # A month with no payslip is not a blank cell - it is salary the school
        # owes but has not run yet. Quote what it *would* be from the person's
        # active structure, so the accountant can see the size of the gap and
        # generate it, instead of an unexplained dash.
        staff = list(Employee.objects.filter(is_active=True)
                     .select_related('department', 'staff_type'))
        structures = {
            eid: s for eid, s in self._active_structures(
                [e.id for e in staff]).items()
        }

        slips = Payslip.objects.filter(year=year, month__in=months) \
            .select_related('employee')

        by_emp: dict = {}
        for s in slips:
            cell = by_emp.setdefault(s.employee_id, {'employee': s.employee, 'months': {}})
            cell['months'][s.month] = {
                'payslip_id': s.id,
                'status': s.status,
                'net': Decimal(s.net_pay or 0),
                'gross': Decimal(s.gross_pay or 0),
            }

        # Pre-compute what the engine says each missing month would produce, so
        # the "not yet run" cell quotes the same figure `generate` will write.
        # Using the cached `SalaryStructure.net_salary` here instead was the
        # second source of stale numbers: it was last written whenever someone
        # last opened the structure form, so a package edited yesterday and a
        # package edited today both looked the same on this screen.
        #
        # Only the gaps are worked out. A month that already has a payslip is
        # read off that payslip and a month that has not happened yet is locked,
        # so neither ever looks at the projection — and computing them anyway
        # was the single most expensive thing on this screen. What is left is
        # the months a person is genuinely owed and payroll has never run.
        from .deduction_engine import compute, split_by_signoff, total_of, check_net
        academic_year = getattr(self.request, 'academic_year', None)
        gaps = {}
        for e in staff:
            if not structures.get(e.id):
                continue
            slipped = (by_emp.get(e.id) or {}).get('months', {})
            months_left = [m for m in months if m not in slipped and m not in future]
            if months_left:
                gaps[e.id] = months_left

        ctx = deduction_engine.Prefetch(
            [e for e in staff if e.id in gaps], year, months,
            academic_year=academic_year, read_only=True)
        settings_row = ctx.settings_row
        projected_by_emp: dict = {}
        for e in staff:
            ms = gaps.get(e.id)
            if not ms:
                continue
            st = structures[e.id]
            gross = deduction_engine.q(st.gross_salary)
            basic = deduction_engine.q(st.basic_salary)
            allowances = deduction_engine.q(gross - basic)
            by_month = {}
            for m in ms:
                lines, _p, _w = compute(
                    e, st, year, m,
                    academic_year=academic_year,
                    basic=basic, total_allowances=allowances, gross=gross, ctx=ctx)
                charged, _h, _n = split_by_signoff(lines, settings_row)
                ded = total_of(charged)
                net, blocked = check_net(gross, ded)
                if blocked:
                    net = None
                by_month[m] = {'gross': gross, 'deductions': ded, 'net': net}
            projected_by_emp[e.id] = by_month

        rows = []
        for e in staff:
            st = structures.get(e.id)
            if e.id not in by_emp and not include_draft and not st:
                # No payslip this year and no salary on file - nothing to show.
                continue
            entry = by_emp.get(e.id)
            cells, due, paid, advanced = {}, Decimal('0'), Decimal('0'), Decimal('0')
            for m in months:
                # Money already handed over against this month, shown as its own
                # line so the accountant can see the two legs separately.
                advs = adv_by_month.get(m, [])
                adv_total = sum((Decimal(a.amount or 0) for a in advs), Decimal('0'))
                adv_open = sum((Decimal(a.amount or 0) for a in advs if a.status == 'Pending'), Decimal('0'))
                adv_done = sum((Decimal(a.amount or 0) for a in advs if a.status == 'Settled'), Decimal('0'))
                advanced += adv_open
                # A cell's `net` is the *outstanding* amount for that month:
                # unpaid advance if nothing is owed as salary, else the
                # salary itself. The two are never summed into one figure, or
                # an advance would look like it is payable as a salary month.
                adv_net = adv_open

                if m in future:
                    cells[str(m)] = {
                        'state': 'future' if not advs else 'advance',
                        'net': adv_net or None,
                        'advance_pending': adv_open, 'advance_settled': adv_done,
                        'payslip_id': None, 'status': None,
                    }
                    continue
                hit = (entry or {}).get('months', {}).get(m)
                if not hit:
                    projected = (projected_by_emp.get(e.id) or {}).get(m) if st else None
                    cells[str(m)] = {
                        'state': 'advance' if advs else ('missing' if not projected else 'notrun'),
                        'net': adv_net or (projected['net'] if projected else None),
                        'projected': projected,
                        'has_structure': bool(st),
                        'advance_pending': adv_open, 'advance_settled': adv_done,
                        'payslip_id': None, 'status': None,
                    }
                elif hit['status'] == 'Paid':
                    paid += hit['net']
                    cells[str(m)] = {'state': 'paid', 'net': hit['net'], 'payslip_id': hit['payslip_id'],
                                     'status': 'Paid', 'advance_pending': Decimal('0'),
                                     'advance_settled': adv_done}
                elif hit['status'] == 'Cancelled':
                    cells[str(m)] = {'state': 'cancelled', 'net': None, 'payslip_id': hit['payslip_id'],
                                     'status': 'Cancelled', 'advance_pending': adv_open,
                                     'advance_settled': adv_done}
                else:
                    due += hit['net']
                    cells[str(m)] = {'state': 'due', 'net': hit['net'], 'payslip_id': hit['payslip_id'],
                                     'status': hit['status'], 'advance_pending': adv_open,
                                     'advance_settled': adv_done}
            row_notrun, row_notrun_gross = Decimal('0'), Decimal('0')
            for m in months:
                c = cells.get(str(m)) or {}
                if c.get('state') == 'notrun':
                    row_notrun += c.get('net') or Decimal('0')
                    row_notrun_gross += (c.get('projected') or {}).get('gross') or Decimal('0')
            rows.append({
                'employee_id': e.id,
                'employee_code': e.employee_code,
                'name': e.full_name,
                'staff_type': e.staff_type.name if e.staff_type_id else '',
                'department': e.department.name if e.department_id else '',
                'cells': cells,
                'due_total': due,
                'paid_total': paid,
                'advance_total': advanced,
                'notrun_total': row_notrun,
                'notrun_gross': row_notrun_gross,
            })

        return Response({
            'year': year,
            'months': months,
            'payable_months': payable,
            'future_months': future,
            'added_for_advance': added_for_advance,
            'current_month': this_month,
            'rows': rows,
            'total_due': sum((r['due_total'] for r in rows), Decimal('0')),
            'total_paid': sum((r['paid_total'] for r in rows), Decimal('0')),
            'total_advance': sum((r['advance_total'] for r in rows), Decimal('0')),
            # Salary that is owed but has never been run - the gap, not a bill.
            'total_notrun': sum((r['notrun_total'] for r in rows), Decimal('0')),
            'total_notrun_gross': sum((r['notrun_gross'] for r in rows), Decimal('0')),
        })

    @action(detail=False, methods=['get'])
    def register(self, request):
        """The salary register: every month, every staff member, one block each.

        The pay grid is a working tool for settling a run. This is the other
        shape a school actually needs - a document that reads top to bottom for
        the year, month by month, showing gross, what was deducted and what each
        person netted, with a total per month. That is what gets printed for
        the file and signed off, so it is grouped by month rather than by person.
        """
        bs_year_now, bs_month_now = bs_now()
        try:
            year = int(request.query_params.get('year') or bs_year_now)
        except (TypeError, ValueError):
            raise ValidationError({'year': 'Year must be a number.'})
        if not 2000 <= year <= bs_year_now + 1:
            raise ValidationError({'year': f'Year must be between 2000 and {bs_year_now + 1}.'})

        upto_current = str(request.query_params.get('upto_current', '')).lower() in ('1', 'true', 'yes')
        raw = request.query_params.get('months')
        if raw in (None, ''):
            end = bs_month_now if year == bs_year_now else 12
            months = list(range(1, end + 1)) if upto_current else list(range(1, 13))
        else:
            months = sorted({int(x) for x in str(raw).split(',') if x.strip()})
        bad = [m for m in months if not 1 <= m <= 12]
        if bad:
            raise ValidationError({'months': f"Month must be 1-12 (got {', '.join(map(str, bad))})."})

        # `staff_type` is read for every row, so it is selected too. Grouped by
        # month in Python below: `slips.filter(month=m)` per month re-queries
        # the table and throws the `select_related` away with it, which is what
        # made the register cost 201 queries to print one month.
        slips = list(
            Payslip.objects.filter(year=year, month__in=months)
            .select_related('employee', 'employee__department', 'employee__staff_type')
            .order_by('month', 'employee__employee_code')
        )
        slips_by_month = {}
        for s in slips:
            slips_by_month.setdefault(s.month, []).append(s)

        # One query for every deduction line in the year, keyed by payslip, so
        # the register can show *what* was taken off each person and not just a
        # single total. Pulled per-block rather than per-row to keep this to a
        # couple of queries instead of one per staff member.
        lines_by_payslip = {}
        pending_by_payslip = {}
        if months:
            for line in PayrollDeduction.settled().filter(
                    year=year, month__in=months
            ).select_related('deduction').order_by('source', 'label'):
                lines_by_payslip.setdefault(line.payslip_id, []).append({
                    'label': line.label,
                    'amount': line.amount,
                    'source': line.source,
                    'category': (line.deduction.category if line.deduction_id else ''),
                    'account_code': (line.deduction.account_code if line.deduction_id else ''),
                    'reason': line.reason,
                    'status': line.status,
                })
            # Held lines are listed separately rather than left out. The month
            # total will move by exactly this much the day they are signed, and
            # a register that hides that is how a payroll run gets queried a
            # month later.
            for line in PayrollDeduction.objects.filter(
                    year=year, month__in=months, status='Pending'
            ).select_related('deduction').order_by('source', 'label'):
                pending_by_payslip.setdefault(line.payslip_id, []).append({
                    'label': line.label,
                    'amount': line.amount,
                    'source': line.source,
                    'reason': line.reason,
                })

        blocks = []
        y_gross = y_ded = y_net = y_paid = y_due = Decimal('0')
        for m in months:
            rows = [{
                'payslip_id': s.id, 'payslip_no': s.payslip_no,
                'employee_id': s.employee_id, 'employee_code': s.employee.employee_code,
                'name': s.employee.full_name,
                'staff_type': s.employee.staff_type.name if s.employee.staff_type_id else (s.employee.designation.name if s.employee.designation_id else ''),
                'category': employee_category(s.employee),
                'department': s.employee.department.name if s.employee.department_id else '',
                'basic': Decimal(s.basic_salary or 0),
                'allowances': Decimal(s.total_allowances or 0),
                'gross': Decimal(s.gross_pay or 0),
                'deductions': Decimal(s.total_deductions or 0),
                'net': Decimal(s.net_pay or 0),
                'status': s.status,
                'paid_date': s.payment_date,
                # Empty for slips generated before deduction lines existed; the
                # register falls back to the stored JSON in that case.
                'deduction_lines': lines_by_payslip.get(s.id, []),
                'pending_deductions': pending_by_payslip.get(s.id, []),
            } for s in slips_by_month.get(m, [])]

            g = sum((r['gross'] for r in rows), Decimal('0'))
            d_ = sum((r['deductions'] for r in rows), Decimal('0'))
            n = sum((r['net'] for r in rows), Decimal('0'))
            paid = sum((r['net'] for r in rows if r['status'] == 'Paid'), Decimal('0'))
            # Per-heading month totals, so a block says "Rs. 4,998 of this was
            # PF" rather than only the sum.
            by_heading = {}
            for r in rows:
                for line in r['deduction_lines']:
                    key = line['label']
                    cur = by_heading.setdefault(
                        key, {'label': key, 'source': line['source'], 'amount': Decimal('0')})
                    cur['amount'] += line['amount']
            head_totals = sorted(by_heading.values(),
                                  key=lambda x: -x['amount'])
            pending_total = sum(
                (Decimal(p['amount']) for r in rows for p in r['pending_deductions']),
                Decimal('0'))
            blocks.append({
                'month': m,
                'rows': rows,
                'deduction_headings': head_totals,
                'pending_total': pending_total,
                'total_gross': g, 'total_deductions': d_, 'total_net': n,
                'total_paid': paid, 'total_unpaid': n - paid,
                'count': len(rows),
                'paid_count': len([r for r in rows if r['status'] == 'Paid']),
                'teaching': len([r for r in rows if r['category'] == 'Teaching']),
                'non_teaching': len([r for r in rows if r['category'] == 'Non-Teaching']),
            })
            y_gross += g; y_ded += d_; y_net += n; y_paid += paid; y_due += n - paid

        return Response({
            'year': year,
            'months': months,
            'blocks': blocks,
            'year_total_gross': y_gross,
            'year_total_deductions': y_ded,
            'year_total_net': y_net,
            'year_total_paid': y_paid,
            'year_total_unpaid': y_due,
        })

    @action(detail=False, methods=['get'])
    def ledger(self, request):
        """One staff member's salary history, month by month.

        The bulk grid answers "who is owed", but an accountant or a teacher
        asking about their own pay needs the opposite: every month on record,
        what it came to, whether it was paid, and which batch settled it. That
        is the single view that makes an individual payslip traceable, so it is
        worth having rather than making someone reassemble it by hand.
        """
        raw_id = request.query_params.get('employee_id')
        if not raw_id:
            raise ValidationError({'employee_id': 'Which staff member?'})
        try:
            emp = Employee.objects.select_related('department', 'staff_type').get(pk=int(raw_id))
        except (Employee.DoesNotExist, ValueError):
            raise ValidationError({'employee_id': 'No such staff member.'})

        # Chronological order starting at Baisakh (month 1) — a salary bill is
        # read from the start of the fiscal year forward, newest-payment-first
        # hides the fact that Baisakh is the first month of the session.
        slips = Payslip.objects.filter(employee=emp).order_by('year', 'month')
        rows = [{
            'payslip_id': s.id,
            'payslip_no': s.payslip_no,
            'year': s.year, 'month': s.month,
            'gross': Decimal(s.gross_pay or 0),
            'deductions': Decimal(s.total_deductions or 0),
            'net': Decimal(s.net_pay or 0),
            'status': s.status,
            'payment_date': s.payment_date,
            'payment_date_bs': s.payment_date_bs,
            'payment_mode': s.payment_mode,
            'transaction_id': s.transaction_id,
            'batch_no': (s.payments.select_related('batch').first().batch.batch_no
                         if s.payments.exists() else ''),
        } for s in slips]

        advances = [{
            'id': a.id, 'amount': Decimal(a.amount or 0),
            'adjustment_year': a.adjustment_year, 'adjustment_month': a.adjustment_month,
            'year': a.adjustment_year, 'month': a.adjustment_month,
            'paid_date': a.paid_date, 'paid_date_bs': a.paid_date_bs,
            'status': a.status, 'transaction_id': a.transaction_id,
            'settled_batch_no': a.settled_by_batch.batch_no if a.settled_by_batch_id else '',
            'remarks': a.remarks,
        } for a in SalaryAdvance.objects.filter(employee=emp).order_by('-adjustment_year', '-adjustment_month')]

        return Response({
            'employee': {
                'id': emp.id, 'employee_code': emp.employee_code, 'name': emp.full_name,
                'designation': emp.designation.name if emp.designation_id else '',
                'department': emp.department.name if emp.department_id else '',
                'staff_type': emp.staff_type.name if emp.staff_type_id else '',
                'phone': emp.phone or '',
            },
            'rows': rows,
            'advances': advances,
            'total_gross': sum((r['gross'] for r in rows), Decimal('0')),
            'total_deductions': sum((r['deductions'] for r in rows), Decimal('0')),
            'total_paid': sum((Decimal(r['net'] or 0) for r in rows if r['status'] == 'Paid'), Decimal('0')),
            'total_unpaid': sum((Decimal(r['net'] or 0) for r in rows if r['status'] != 'Paid'), Decimal('0')),
        })

    @action(detail=False, methods=['post'])
    def bulk_pay(self, request):
        """Settle a batch of salary months in one go.

        The accountant ticks individual staff-month cells, and this turns that
        into two things at once: a `PaymentBatch` holding the run as a whole
        (date, mode, reference, totals) for the books, and one
        `PaymentTransaction` per ticked cell for the ledger. So it looks like a
        single bulk payment but stays auditable per teacher per month.

        Three rules are enforced here rather than in the browser, because a
        payroll mistake is expensive to undo:

        * a month in the future is refused unless the caller explicitly allows
          advance salary;
        * a payslip that is already paid, cancelled, or unknown is skipped and
          reported, never silently rewritten;
        * the unique constraint on `PaymentTransaction.payslip` is the last line
          of defence against paying the same month twice.
        """
        ids = request.data.get('ids')
        if isinstance(ids, str):
            ids = [x for x in ids.split(',') if x.strip()]
        ids = [int(i) for i in ids] if ids else []
        if not ids:
            raise ValidationError({'ids': 'Tick the staff months you are paying.'})

        date_ad = request.data.get('payment_date') or str(timezone.localdate())
        try:
            date_ad = datetime.date.fromisoformat(str(date_ad))
        except ValueError:
            raise ValidationError({'payment_date': 'Use YYYY-MM-DD.'})
        date_bs = request.data.get('payment_date_bs') or str(
            english_to_nepali_converter(date_ad.year, date_ad.month, date_ad.day)
        )
        mode = str(request.data.get('payment_mode') or 'cash')
        valid_modes = {c[0] for c in Payslip._meta.get_field('payment_mode').choices}
        if mode not in valid_modes:
            raise ValidationError({
                'payment_mode': f"Pick one of: {', '.join(sorted(valid_modes))}."
            })
        txn = str(request.data.get('transaction_id') or '')[:80]
        remarks = str(request.data.get('remarks') or '')
        allow_advance = str(request.data.get('allow_advance', '')).lower() in ('1', 'true', 'yes')
        paid_by = request.user if request.user.is_authenticated else None

        bs_year_now, bs_month_now = bs_now()
        with transaction.atomic():
            qs = Payslip.objects.select_related('employee').filter(id__in=ids)

            # Guard 1: refuse future months. Paying Kartik in Ashwin is an
            # advance, and an advance is a different, deliberate action.
            future = []
            if not allow_advance:
                for p in qs:
                    if p.year > bs_year_now or (p.year == bs_year_now and p.month > bs_month_now):
                        future.append({'payslip_no': p.payslip_no, 'name': p.employee.full_name,
                                       'year': p.year, 'month': p.month})
            if future:
                raise ValidationError({
                    'ids': f"{len(future)} selected month(s) have not happened yet - "
                           f"that is an advance, not a salary payment. Re-send with "
                           f"allow_advance=true if that is really what you mean.",
                })

            # Guard 2: anything not sitting in 'Generated' cannot be paid. The
            # accountant is told which, rather than the run quietly shrinking.
            not_payable = [
                {'id': p.id, 'payslip_no': p.payslip_no,
                 'employee_name': p.employee.full_name, 'status': p.status}
                for p in qs.exclude(status='Generated')
            ]
            # Guard 3: already settled in an earlier batch.
            settled = set(
                PaymentTransaction.objects.filter(payslip_id__in=ids)
                .values_list('payslip_id', flat=True)
            )
            targets = [p for p in qs.filter(status='Generated')
                       if p.id not in settled and p.id not in {s['id'] for s in not_payable}]

            # Nothing left to settle. Creating a zero-value batch would litter
            # the report with runs that paid nobody, so say so instead.
            if not targets:
                return Response({
                    'batch_id': None, 'batch_no': None, 'paid_count': 0, 'skipped': not_payable,
                    'payment_date': date_ad, 'payment_date_bs': date_bs,
                    'payment_mode': mode, 'transaction_id': txn,
                    'employee_count': 0, 'item_count': 0, 'total_net': Decimal('0'),
                    'paid': [],
                    'detail': 'Nothing to pay - every slip you picked is already settled or cancelled.',
                })

            month_labels = sorted({f'{p.month:02d}/{p.year}' for p in targets})
            batch = PaymentBatch.objects.create(
                payment_date=date_ad, payment_date_bs=date_bs, payment_mode=mode,
                transaction_id=txn, remarks=remarks,
                total_amount=sum((Decimal(p.net_pay or 0) for p in targets), Decimal('0')),
                employee_count=len({p.employee_id for p in targets}),
                item_count=len(targets),
                months=', '.join(month_labels),
                created_by=paid_by,
            )

            rows = []
            settled_advances = []
            for p in targets:
                p.status = 'Paid'
                p.payment_date = date_ad
                p.payment_date_bs = date_bs
                p.payment_mode = mode
                p.transaction_id = txn
                if remarks:
                    p.remarks = remarks
                if paid_by:
                    p.generated_by = paid_by
                p.save(update_fields=['status', 'payment_date', 'payment_date_bs',
                                      'payment_mode', 'transaction_id', 'remarks',
                                      'generated_by', 'updated_at'])
                PaymentTransaction.objects.create(
                    batch=batch, payslip=p, employee_id=p.employee_id,
                    year=p.year, month=p.month, amount=Decimal(p.net_pay or 0),
                )
                # An advance given against this month has now been earned, so
                # link it to the batch that paid the month. The money is not
                # deducted from the payslip - that would silently rewrite a
                # figure the teacher has already been shown - it is recorded as
                # settled so the ledger shows both legs.
                for adv in SalaryAdvance.objects.filter(
                        employee_id=p.employee_id, adjustment_year=p.year,
                        adjustment_month=p.month, status='Pending'):
                    adv.status = 'Settled'
                    adv.settled_by_batch = batch
                    adv.settled_date = date_ad
                    adv.save(update_fields=['status', 'settled_by_batch', 'settled_date'])
                    settled_advances.append({'id': adv.id, 'employee_name': p.employee.full_name,
                                             'amount': Decimal(adv.amount or 0),
                                             'year': p.year, 'month': p.month})

                rows.append({'id': p.id, 'payslip_no': p.payslip_no,
                             'employee_name': p.employee.full_name,
                             'month': p.month, 'year': p.year,
                             'net': Decimal(p.net_pay or 0)})

        # The accounting entry for this release, posted after the salaries
        # themselves are settled so a ledger problem cannot roll back a payment.
        vouchers = _post_payroll_journal(
            request, batch, request.user if request.user.is_authenticated else None) or []

        return Response({
            'batch_id': batch.id,
            'batch_no': batch.batch_no,
            'paid_count': len(rows),
            'skipped': not_payable,
            'voucher_no': vouchers[0]['voucher_no'] if vouchers else '',
            'vouchers': vouchers,
            'payment_date': date_ad,
            'payment_date_bs': date_bs,
            'payment_mode': mode,
            'transaction_id': txn,
            'employee_count': batch.employee_count,
            'item_count': batch.item_count,
            'total_net': batch.total_amount,
            'settled_advances': settled_advances,
            'paid': rows,
        })

    @action(detail=False, methods=['post', 'delete'])
    def bulk_delete(self, request):
        """Delete several payslips in one request.

        Two ways in: an explicit `ids` list from the ticked rows, or a period
        filter (`year` + `months` + optional `status`) for clearing a whole
        month. Either way the deletes share one transaction, so a failure part
        way through leaves the ledger untouched rather than half-cleared.

        A month that has been paid is never cleared this way. The guard runs over
        the whole target set before a single row goes, so a selection of thirty
        rows that happens to include one paid slip is refused outright rather
        than deleting the other twenty-nine and then failing - which would look
        exactly like a silent partial delete to whoever was tidying up.
        """
        ids = request.data.get('ids')
        if isinstance(ids, str):
            ids = [x for x in ids.split(',') if x.strip()]
        ids = [int(i) for i in ids] if ids else []

        if ids:
            qs = Payslip.objects.filter(id__in=ids)
        elif request.data.get('year'):
            year, months = self._periods(request)
            qs = Payslip.objects.filter(year=year, month__in=months)
            status = request.data.get('status')
            if status and status != 'all':
                qs = qs.filter(status__iexact=status)
        else:
            raise ValidationError(
                {'ids': 'Tick the payslips to delete, or send a year and month.'}
            )

        # Snapshot before deleting so the confirmation can show what went away.
        snapshot = list(qs.values('id', 'payslip_no', 'net_pay', 'status'))
        if not snapshot:
            return Response({
                'deleted_count': 0, 'deleted': [], 'total_net': Decimal('0'),
                'detail': 'No matching payslips - nothing was deleted.',
            })

        self._guard_paid_slips(
            Payslip.objects.filter(id__in=[s['id'] for s in snapshot])
            .select_related('employee'),
            force=self._forced(request))

        if self._forced(request):
            self._rebuild_batches([s['id'] for s in snapshot])

        with transaction.atomic():
            deleted, _ = qs.delete()

        return Response({
            'deleted_count': len(snapshot),
            'deleted': [
                {'id': s['id'], 'payslip_no': s['payslip_no'], 'net': s['net_pay'],
                 'status': s['status']}
                for s in snapshot
            ],
            'total_net': sum((Decimal(s['net_pay'] or 0) for s in snapshot), Decimal('0')),
        })


class SalaryAdvanceViewSet(viewsets.ModelViewSet):
    """Salary paid before the month it belongs to.

    An advance is not a payslip and does not mark a month paid - it is its own
    record that names the month it will settle against. When that month is
    finally paid, `PayslipViewSet.bulk_pay` links the two, so the ledger shows
    the advance and the salary it covered.
    """
    queryset = SalaryAdvance.objects.select_related('employee', 'settled_by_batch', 'created_by').all()
    serializer_class = SalaryAdvanceSerializer
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['status', 'employee', 'adjustment_year', 'adjustment_month']
    search_fields = ['employee__first_name', 'employee__last_name', 'employee__employee_code',
                     'transaction_id', 'remarks']

    def perform_create(self, serializer):
        data = serializer.validated_data
        month = int(data.get('adjustment_month') or 0)
        year = int(data.get('adjustment_year') or 0)
        if not 1 <= month <= 12:
            raise ValidationError({'adjustment_month': 'Month must be 1-12.'})
        bs_year_now, _ = bs_now()
        if not 2000 <= year <= bs_year_now + 1:
            raise ValidationError({'adjustment_year': f'Year must be between 2000 and {bs_year_now + 1}.'})
        # The browser checks this too, but a zero-value advance is a bookkeeping
        # trap rather than a typo, so the server refuses it outright.
        if Decimal(data.get('amount') or 0) <= 0:
            raise ValidationError({'amount': 'Amount must be more than zero.'})
        if not data.get('paid_date'):
            raise ValidationError({'paid_date': 'When was the money handed over?'})
        if not data.get('paid_date_bs'):
            d = data['paid_date']
            data['paid_date_bs'] = str(english_to_nepali_converter(d.year, d.month, d.day))
        serializer.save(created_by=self.request.user)

    def get_queryset(self):
        qs = super().get_queryset()
        emp = self.request.query_params.get('employee')
        if emp:
            qs = qs.filter(employee_id=emp)
        return qs


class PaymentBatchViewSet(viewsets.ReadOnlyModelViewSet):
    """Salary release runs, for the batch report and the audit trail.

    Read-only on purpose: a batch is a historical fact. Correcting a mistake
    means reversing the payslips inside it, not editing the header, so the
    numbers keep matching the ledger.
    """
    queryset = PaymentBatch.objects.select_related('created_by').prefetch_related(
        'transactions__employee'
    ).all()
    serializer_class = PaymentBatchSerializer
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['status', 'payment_mode']
    search_fields = ['batch_no', 'transaction_id', 'remarks', 'months']

    @action(detail=True, methods=['get'])
    def lines(self, request, pk=None):
        """The individual salary months inside one batch."""
        batch = self.get_object()
        rows = [
            {'id': t.id, 'payslip_no': t.payslip.payslip_no,
             'employee_name': t.employee.full_name,
             'employee_code': t.employee.employee_code,
             'year': t.year, 'month': t.month, 'amount': t.amount}
            for t in batch.transactions.select_related('payslip', 'employee').all()
        ]
        return Response({
            'id': batch.id, 'batch_no': batch.batch_no, 'payment_date': batch.payment_date,
            'payment_date_bs': batch.payment_date_bs, 'payment_mode': batch.payment_mode,
            'transaction_id': batch.transaction_id, 'remarks': batch.remarks,
            'status': batch.status, 'months': batch.months,
            'total_amount': batch.total_amount,
            'employee_count': batch.employee_count, 'item_count': batch.item_count,
            'created_by': batch.created_by.full_name if batch.created_by else '',
            'rows': rows,
        })

    @action(detail=True, methods=['get'])
    def slips(self, request, pk=None):
        """The full payslip figures for every month in one batch.

        `lines` answers "what did this run pay"; this answers "print me the
        slips", so it carries the whole earnings breakdown - basic, each
        allowance, each deduction, gross, net - plus the staff details a
        payslip has to name. Without it the front end would have to fetch each
        payslip one at a time to draw a run of 30.

        The deduction lines come from the `PayrollDeduction` rows the engine
        wrote when the payslip was generated - the same rows the register and
        any later dispute are answered from, so the printed slip cannot drift
        from the ledger.

        Slips generated before those rows existed fall back to deriving the
        statutory amounts from the structure's percentages. That fallback only
        covers PF/SSF/CIT/Tax, because those were the only deductions the old
        engine ever produced; anything else on an old slip is already visible as
        a gap between the lines and `total_deductions`, which is better than
        printing a breakdown that does not add up.

        Each row carries only the months its own batch settles. This endpoint
        used to send every month the person had for the BS year as well, and the
        slip printed the whole year with the settled months shaded - the theory
        being that a teacher wants their year against their name. In practice it
        put months they had already been paid on a separate slip into this one,
        so the printed total was for the year while the batch's own figure
        covered one release, and the two did not agree. The run's months are the
        run's record; anything else belongs on the slip for the run that paid it.
        """
        batch = self.get_object()

        batch_payslip_ids = [t.payslip_id for t in batch.transactions.all()]
        staff_of_batch = Payslip.objects.filter(
            id__in=batch_payslip_ids).values_list('employee_id', flat=True)
        # Materialised, because it is walked more than once below.
        staff_of_batch = list(staff_of_batch)

        # Every deduction line for these payslips, settled or not.
        #
        # `stored` keeps only the settled ones because it feeds the amount grid.
        # `detail_lines` keeps everything, because a printed slip that answers
        # "kati deduct vayo" has to name the pending lines too - a teacher whose
        # loan instalment is still awaiting approval can see it named and
        # flagged, rather than watching it vanish from the page.
        detail_lines = {}
        for line in PayrollDeduction.objects.filter(
                payslip_id__in=batch_payslip_ids
        ).select_related('deduction').exclude(status='Rejected').order_by('source', 'label'):
            detail_lines.setdefault(line.payslip_id, []).append(line)

        def deduction_rows(p):
            """One row per deduction heading, with why it was taken.

            Three sources, in order of how much they can be trusted:
            the `PayrollDeduction` rows the engine wrote (they carry the
            category, the reason and the approval state), then the JSON the
            payslip itself was generated with, then the structure's statutory
            percentages for slips old enough to predate the engine.

            The middle layer is the one that was missing. `Payslip.deductions`
            holds the real per-heading split written at generation time, so
            without it a slip whose lines are still Pending printed one
            "Other Deductions" lump instead of the headings - the page said
            money went, but not where.
            """
            rows = []
            seen = set()

            for line in detail_lines.get(p.id, []):
                label = (line.label or '').strip() or 'Deduction'
                amount = Decimal(str(line.amount or 0)).quantize(Decimal('0.01'))
                if amount <= 0:
                    continue
                # The category lives on the `Deduction` catalogue row this line
                # points at; `source` is the coarser fallback for a line entered
                # by hand with no catalogue row behind it. Reading
                # `line.deduction_category` here raised AttributeError on every
                # batch, so no payslip in the app could ever be printed.
                category = ''
                if line.deduction_id:
                    category = getattr(line.deduction, 'category', '') or ''
                if not category:
                    category = 'statutory' if line.source == 'statutory' else (line.source or '')
                rows.append({
                    'label': label,
                    'amount': amount,
                    'category': category,
                    'source': line.source or '',
                    'reason': line.reason or line.reference or '',
                    'status': line.status or '',
                    'origin': 'line',
                })
                seen.add(label)

            if not rows and p.deductions:
                for label, amount in (p.deductions or {}).items():
                    label = (label or '').strip() or 'Deduction'
                    value = Decimal(str(amount or 0)).quantize(Decimal('0.01'))
                    if value <= 0:
                        continue
                    rows.append({
                        'label': label, 'amount': value, 'category': '',
                        'source': '', 'reason': '', 'status': '',
                        'origin': 'payslip',
                    })
                    seen.add(label)

            if not rows and p.salary_structure:
                for label, attr in (('Provident Fund', 'pf_deduct_percent'),
                                    ('Social Security Fund', 'ssf_deduct_percent'),
                                    ('Citizen Investment Trust', 'cit_deduct_percent'),
                                    ('Income Tax', 'tax_deduct_percent')):
                    percent = Decimal(getattr(p.salary_structure, attr) or 0)
                    if percent:
                        rows.append({
                            'label': label,
                            'amount': (p.basic_salary * percent / 100).quantize(Decimal('0.01')),
                            'category': 'statutory', 'source': 'statutory',
                            'reason': f'{percent}% of basic salary',
                            'status': 'Applied', 'origin': 'structure',
                        })
                        seen.add(label)

            return rows

        def deduction_dict(p):
            """The settled headings for one payslip, as label -> amount."""
            return {r['label']: str(r['amount']) for r in deduction_rows(p)}

        def figures(p):
            """The figures every slip row carries, whatever it is a row of."""
            return {
                'payslip_id': p.id,
                'payslip_no': p.payslip_no,
                'year': p.year,
                'month': p.month,
                'basic_salary': p.basic_salary,
                'allowances': p.allowances or {},
                'deductions': deduction_dict(p),
                # What went into that dict and why, so the slip can print the
                # category and the reason beside every heading.
                'deduction_details': [
                    {**r, 'amount': float(r['amount'])} for r in deduction_rows(p)
                ],
                'total_allowances': p.total_allowances,
                'total_deductions': p.total_deductions,
                'gross_pay': p.gross_pay,
                'net_pay': p.net_pay,
                'status': p.status,
                'payment_date': p.payment_date,
                'payment_date_bs': p.payment_date_bs,
                'payment_mode': p.payment_mode,
                'transaction_id': p.transaction_id,
                'remarks': p.remarks,
                # Every row on a printed slip is settled by this batch, so this
                # is no longer a per-month flag to shade against.
                'in_batch': True,
            }

        # Which subjects each member of staff is allocated to.
        #
        # Only the allocation - the subject and the class it is taught to. It is
        # what makes a printed slip readable ("who am I, what do I teach"), and
        # it is deliberately NOT presented as a split of the salary: the salary
        # structure is one figure for the whole person, with no per-subject
        # rate to divide it by, so any such split would be invented on the page.
        subjects_by_staff = {}
        for sa in TeacherSubjectAssignment.objects.filter(
                employee_id__in=staff_of_batch, is_active=True
        ).select_related('subject', 'class_room'):
            subjects_by_staff.setdefault(sa.employee_id, []).append({
                'subject': sa.subject.name if sa.subject else '',
                'subject_code': sa.subject.code if sa.subject else '',
                'class_room': sa.class_room.name if sa.class_room else '',
                'academic_year': sa.academic_year.name if sa.academic_year else '',
            })
        for rows in subjects_by_staff.values():
            rows.sort(key=lambda r: (r['class_room'], r['subject']))

        slips = []
        for t in batch.transactions.select_related(
                'payslip', 'payslip__salary_structure', 'employee',
                'employee__designation', 'employee__department',
                'employee__staff_type').all():
            p = t.payslip
            emp = t.employee
            slips.append({
                **figures(p),
                'employee_code': emp.employee_code,
                'employee_name': emp.full_name,
                'designation': emp.designation.name if emp.designation else '',
                'department': emp.department.name if emp.department else '',
                'staff_type': emp.staff_type.name if emp.staff_type else '',
                'phone': emp.phone,
                'subjects': subjects_by_staff.get(emp.id, []),
            })
        return Response({
            'batch': PaymentBatchSerializer(batch).data,
            'slips': slips,
        })


class AllowanceViewSet(viewsets.ModelViewSet):
    queryset = Allowance.objects.all()
    serializer_class = AllowanceSerializer
    permission_classes = [IsAdminOrAccountant]

    @action(detail=False, methods=['post', 'delete'])
    def bulk_delete(self, request):
        return _bulk_delete(request, Allowance, 'name')


class DeductionViewSet(viewsets.ModelViewSet):
    """The deduction catalogue — what may be deducted and how it is worked out."""

    queryset = Deduction.objects.all()
    serializer_class = DeductionSerializer
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['category', 'is_active', 'is_automatic', 'is_recurring', 'is_percentage']
    search_fields = ['name', 'code']

    @action(detail=False, methods=['post', 'delete'])
    def bulk_delete(self, request):
        return _bulk_delete(request, Deduction, 'name')


class StaffDeductionViewSet(viewsets.ModelViewSet):
    """Recurring deductions assigned to individual staff.

    One row says "this person has this deduction, at this amount, from here".
    The catalogue says what a deduction is; this says who actually has it.
    """

    queryset = StaffDeduction.objects.select_related(
        'employee', 'deduction', 'academic_year', 'created_by').all()
    serializer_class = StaffDeductionSerializer
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['employee', 'deduction', 'academic_year', 'is_active']
    search_fields = ['employee__first_name', 'employee__last_name',
                     'employee__employee_code', 'deduction__name']


class PayrollDeductionViewSet(viewsets.ModelViewSet):
    """The deduction lines actually written onto payslips.

    Read is the important half: this is the per-month, per-staff breakdown the
    printed slip, the register and any later dispute are all answered from.
    """

    queryset = PayrollDeduction.objects.select_related(
        'payslip', 'employee', 'deduction', 'approved_by', 'created_by').all()
    serializer_class = PayrollDeductionSerializer
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['employee', 'payslip', 'deduction', 'source', 'status',
                        'year', 'month']
    search_fields = ['label', 'reason', 'employee__first_name', 'employee__employee_code']

    @action(detail=False, methods=['post'])
    def add_manual(self, request):
        """Type in a one-off deduction against a month, before or after payroll.

        A fine or a property-damage recovery is not a rule - it is an event, so
        it is entered against a specific month rather than set up as something
        that recurs. `reason` is required because an unexplained deduction is
        the thing staff contest hardest.
        """
        data = request.data or {}
        employee = Employee.objects.filter(id=data.get('employee')).first()
        if not employee:
            raise ValidationError({'employee': 'Pick a staff member.'})
        amount = Decimal(str(data.get('amount') or 0))
        if amount <= 0:
            raise ValidationError({'amount': 'Enter an amount greater than zero.'})
        reason = str(data.get('reason') or '').strip()
        if not reason:
            raise ValidationError({'reason': 'Say why - a deduction without a reason gets disputed.'})
        try:
            year = int(data.get('year'))
            month = int(data.get('month'))
        except (TypeError, ValueError):
            raise ValidationError({'month': 'Pick the salary month this applies to.'})
        if not 1 <= month <= 12:
            raise ValidationError({'month': 'Month must be 1-12.'})

        deduction = Deduction.objects.filter(id=data.get('deduction')).first() \
            if data.get('deduction') else None
        payslip = Payslip.objects.filter(
            employee=employee, year=year, month=month).first()

        settings_row = HRSetting.load()
        approved_now = str(data.get('status') or '').lower() == 'approved'
        needs_signoff = deduction_engine.manual_needs_approval(settings_row)
        if approved_now and needs_signoff:
            # Approval is a decision by someone else, so a request to approve at
            # the same time as creating is refused rather than quietly honoured.
            raise ValidationError({
                'status': 'This school requires sign-off on manual deductions — '
                          'it will be created as pending for approval.',
            })
        status = 'Approved' if approved_now else (
            'Pending' if needs_signoff else str(data.get('status') or 'Pending'))

        with transaction.atomic():
            row = PayrollDeduction.objects.create(
                payslip=payslip, employee=employee, deduction=deduction,
                label=str(deduction.name if deduction else (data.get('label') or 'Manual Deduction'))[:150],
                amount=deduction_engine.q(amount), source='manual',
                status=status,
                reference=str(data.get('reference') or '')[:60], reason=reason,
                year=year, month=month,
                created_by=request.user if request.user.is_authenticated else None,
                approved_by=request.user if request.user.is_authenticated else None,
                approved_at=timezone.localtime() if status == 'Approved' else None,
            )
            if payslip:
                _recalculate_payslip_deductions(payslip, request.user)
        return Response(PayrollDeductionSerializer(row).data, status=201)

    @action(detail=False, methods=['post'])
    def approve(self, request):
        """Approve or reject pending lines in one go, then restate the payslip."""
        ids = request.data.get('ids') or []
        decision = str(request.data.get('decision') or '').lower()
        if not ids:
            raise ValidationError({'ids': 'Pick at least one deduction line.'})
        if decision not in ('approve', 'reject'):
            raise ValidationError({'decision': "Say whether to 'approve' or 'reject'."})
        if not request.user.is_authenticated:
            raise ValidationError({'decision': 'Only a signed-in approver can do this.'})

        now = timezone.localtime()
        qs = PayrollDeduction.objects.filter(id__in=ids)
        approved = rejected = 0
        for line in qs.select_related('payslip', 'employee', 'deduction'):
            before = {'status': line.status, 'amount': str(line.amount),
                      'label': line.label}
            if decision == 'approve':
                line.status = 'Approved'
            else:
                line.status = 'Rejected'
            line.approved_by = request.user
            line.approved_at = now
            line.save(update_fields=['status', 'approved_by', 'approved_at', 'updated_at'])
            if decision == 'approve':
                approved += 1
            else:
                rejected += 1
            _log_deduction_decision(request, line, before)

        # Restate every payslip touched, so an approved fine actually reaches
        # the net figure and a rejected one stops being counted.
        restated = []
        for payslip in Payslip.objects.filter(
                id__in=qs.values_list('payslip_id', flat=True).distinct()):
            if _recalculate_payslip_deductions(payslip, request.user):
                restated.append(payslip.id)
        return Response({
            'approved': approved, 'rejected': rejected,
            'restated_payslips': restated,
            'decision': decision,
        })


def _deduction_ledger_account(line):
    """Which ledger account a deducted rupee belongs in.

    Resolved from the line's own catalogue row when it carries an account code,
    otherwise from what the deduction actually *is*. Getting this wrong is not
    a rounding matter: the old fallback credited every unrecognised deduction
    to Salary Payable, so a Rs 500 fine was booked as a liability to the teacher
    and a loan installment shrank a liability that was never raised. Both left
    balances on the balance sheet that no one could explain.
    """
    if line.deduction_id and line.deduction.account_code:
        return line.deduction.account_code
    category = line.deduction.category if line.deduction_id else ''
    if category == 'statutory':
        # PF/SSF/CIT and tax are money held on someone else's behalf and
        # remitted later, so each is a real liability, not salary.
        return '21500' if category == 'tax' else '21600'
    if category in ('loan_installment', 'salary_advance'):
        # Recovering a loan is the school taking its money back, not owing
        # more: it reduces the advance asset.
        return '11500'
    # A fine, a late penalty, an absence deduction or a staff contribution is
    # income to the school.
    return '42300'


def _salary_payment_account(batch):
    """Where the money that reaches the staff actually comes from."""
    return {
        'cash': '11100',            # Cash in Hand
        'cheque': '22200',          # issued, not yet deposited
    }.get(batch.payment_mode, '11300')  # bank transfer, wallet, other


def _post_payroll_journal(request, batch, user):
    """Write the accounting entries for a salary release.

    Returns a list of the vouchers written, each as
    `{voucher_no, description, status}`, so the payment screen can name them.
    An empty list means nothing was written - which is a bookkeeping task for
    the accountant, never a reason to fail a payroll run.

    Payroll had produced no ledger entry at all: cash left the bank and Salary
    Payable never cleared, so the books and the payslips quietly disagreed. Two
    vouchers are written, because they are two different events.

    **The cost of the month** — what the staff member earned:

        Dr  Salary & Benefits      gross
            Cr  PF/SSF Payable      PF, SSF, CIT held for the fund
            Cr  Tax Payable         tax withheld
            Cr  Advance & Prepayments   loan and advance recovery
            Cr  Miscellaneous Income    fines, penalties, contributions
            Cr  Salary Payable      net, still owed

    **The money leaving** — when the batch is actually paid:

        Dr  Salary Payable         net
            Cr  Cash in Hand / Bank Accounts   net

    Only the first leg leaves deductions sitting in their liability accounts,
    which is correct: PF is remitted on its own schedule, not on payday.

    Left as a Draft when the chart of accounts is not seeded, or the period is
    closed. A voucher built against accounts that do not exist fails validation,
    and a failed posting inside a payroll run must not roll back the salaries
    that were just settled. A Draft is a visible bookkeeping task; a missing
    voucher is a silent one.
    """
    try:
        from apps.accounting.models import ChartOfAccount, Voucher, VoucherItem
        from apps.accounting.services import VoucherValidationError, next_voucher_no, post_voucher

        written = []

        def account(code):
            return ChartOfAccount.objects.filter(code=code, is_active=True).first()

        salary = account('51100')
        payable = account('21300')
        if not salary or not payable:
            return []

        # One journal per batch, not per call. Re-running the same release must
        # not post the same salary twice.
        if Voucher.objects.filter(ref_no=batch.batch_no,
                                  description__startswith='Salary ').exists():
            return []

        net = deduction_engine.q(batch.total_amount)
        if net <= 0:
            return []

        # Gross is taken from the payslips, not from `net + deductions`.
        #
        # Deriving it the other way round is what breaks the voucher the moment
        # a line is held for approval: the batch total still carries the payslip's
        # stored deduction, while the per-account split only counts the settled
        # ones, so the expense silently shrinks by the amount under review. The
        # slips are the record; this function only has to describe them.
        slips = list(batch.transactions.select_related('payslip')
                     .values_list('payslip__gross_pay', 'payslip__net_pay'))
        gross = deduction_engine.q(sum((Decimal(g or 0) for g, _n in slips),
                                       Decimal('0')))
        net = deduction_engine.q(sum((Decimal(n or 0) for _g, n in slips),
                                     Decimal('0')))
        if net <= 0 or gross <= 0:
            return []

        held = {}
        for txn in batch.transactions.select_related('payslip'):
            for line in txn.payslip.deduction_lines.select_related('deduction'):
                if line.status in ('Rejected', 'Pending'):
                    continue
                code = _deduction_ledger_account(line)
                if amount := deduction_engine.q(line.amount):
                    held[code] = deduction_engine.q(held.get(code, 0) + amount)
        held = {c: a for c, a in held.items() if account(c)}
        when = batch.payment_date or timezone.localdate()
        ref = batch.batch_no

        def write(description, items, force_draft=False):
            """Create a balanced voucher and post it, or keep it as a draft."""
            dr = sum((Decimal(i['debit']) for i in items), Decimal('0'))
            cr = sum((Decimal(i['credit']) for i in items), Decimal('0'))
            if dr != cr or dr <= 0:
                # A bookkeeping fault, not a reason to leave a wrong entry posted.
                return None
            voucher = Voucher(
                voucher_no=next_voucher_no(),
                voucher_type='Journal',
                date=when,
                date_bs=batch.payment_date_bs or '',
                description=description,
                ref_no=ref,
                created_by=user,
            )
            voucher.save()
            VoucherItem.objects.bulk_create([
                VoucherItem(voucher=voucher, **item) for item in items])
            try:
                if force_draft:
                    raise VoucherValidationError('held for review')
                post_voucher(voucher, approved_by=user)
            except VoucherValidationError:
                # A closed period, or an entry that needs a human. Left as a
                # draft on purpose - visible, and not in the ledger.
                pass
            voucher.refresh_from_db()
            written.append({
                'voucher_no': voucher.voucher_no,
                'description': voucher.description,
                'status': voucher.status,
            })
            return voucher

        # The slips say more was deducted than the settled lines account for.
        # That gap is a fault, not something to book, so it is shown on its own
        # line and the whole entry is held back as a draft for a human to look
        # at. Booking it would mean inventing an account for it.
        itemised = deduction_engine.q(sum(held.values(), Decimal('0')))
        shortfall = deduction_engine.q((gross - net) - itemised)
        if shortfall:
            held[payable.code] = deduction_engine.q(
                held.get(payable.code, Decimal('0')) + shortfall)

        accrual = write(
            f'Salary cost {ref} — {batch.employee_count} staff, {batch.item_count} months'
            + (' — HELD: deductions not fully itemised' if shortfall else ''),
            [{'account_id': salary.id, 'debit': gross, 'credit': Decimal('0.00'),
              'narration': f'Gross salary {ref}'}]
            + [{'account_id': payable.id, 'debit': Decimal('0.00'), 'credit': net,
                'narration': f'Net salary payable {ref}'}]
            + [{'account_id': account(code).id, 'debit': Decimal('0.00'),
                'credit': amount,
                'narration': (f'Deductions held to {code} {ref}' if code != payable.code
                              else f'Deductions awaiting itemisation {ref}')}
               for code, amount in sorted(held.items())],
            force_draft=bool(shortfall),
        )
        if accrual is None:
            return []

        # The release itself. Only worth writing once the accrual is on record,
        # otherwise a payment leg would clear a liability nobody has been told about.
        cash = account(_salary_payment_account(batch))
        if cash is not None and cash.id != payable.id:
            write(
                f'Salary payment {ref} — {batch.employee_count} staff',
                [{'account_id': payable.id, 'debit': net, 'credit': Decimal('0.00'),
                  'narration': f'Net salary cleared {ref}'},
                 {'account_id': cash.id, 'debit': Decimal('0.00'), 'credit': net,
                  'narration': f'Paid via {batch.get_payment_mode_display()} {ref}'}],
            )
        return written
    except Exception:
        # Never let the ledger hold up the payroll. The salaries are settled
        # either way; a missing journal is a bookkeeping task, not a reason to
        # tell the accountant their payment failed.
        return []


def _log_deduction_decision(request, line, before):
    """Write an audit row for one approve/reject.

    A deduction is a change to what somebody is paid, so "who decided this and
    when" has to survive as a record rather than as a column that is overwritten
    by the next edit. Without it a disputed deduction can only be argued about.
    """
    try:
        from apps.audit_log.services import record_audit

        record_audit(
            user=request.user,
            action='APPROVE' if line.status == 'Approved' else 'REJECT',
            module='HR',
            model_name='PayrollDeduction',
            record_type='PayrollDeduction',
            object_id=str(line.id),
            object_repr=f'{line.label} Rs. {line.amount} '
                        f'({line.month}/{line.year} {line.employee.full_name})',
            changes={'status': {'from': before['status'], 'to': line.status}},
            before_data=before,
            after_data={'status': line.status, 'amount': str(line.amount),
                        'label': line.label, 'reason': line.reason,
                        'payslip_id': line.payslip_id},
            description=(
                f'{"Approved" if line.status == "Approved" else "Rejected"} '
                f'deduction {line.label} of Rs. {line.amount} for '
                f'{line.employee.full_name} ({line.month}/{line.year})'
            ),
            request=request,
        )
    except Exception:
        # Audit logging must never be the reason a payroll decision fails.
        pass


def _recalculate_payslip_deductions(payslip, user=None):
    """Restate a paid-or-generated slip from its approved deduction lines.

    Returns True when the figures moved. Manual lines are kept as typed and only
    approved lines count, so a pending fine does not quietly reduce someone's
    net before anyone has signed it off.
    """
    lines = list(PayrollDeduction.objects.filter(
        payslip=payslip).exclude(status__in=('Rejected', 'Pending')))
    pending = list(PayrollDeduction.objects.filter(payslip=payslip, status='Pending'))

    total = deduction_engine.q(sum((ln.amount for ln in lines), Decimal('0')))
    net = deduction_engine.q(payslip.gross_pay) - total

    # Anything awaiting sign-off is named on the slip rather than left out of it
    # silently. A teacher reading "total deducted Rs 4,998" beside a pending
    # Rs 500 fine has no way to know money is being held back; saying so on the
    # record is the difference between a query and a complaint.
    note = ''
    if pending:
        held = deduction_engine.q(sum((ln.amount for ln in pending), Decimal('0')))
        note = ('Awaiting approval: '
                + ', '.join(f'{ln.label} Rs. {deduction_engine.q(ln.amount)}'
                            for ln in pending)
                + f' ({len(pending)} line(s), Rs. {held} not yet deducted)')

    if (payslip.total_deductions != total or payslip.net_pay != net
            or payslip.remarks != note):
        payslip.total_deductions = total
        payslip.net_pay = net
        payslip.deductions = {ln.label: str(ln.amount) for ln in lines}
        payslip.remarks = note
        payslip.save(update_fields=['total_deductions', 'net_pay', 'deductions',
                                    'remarks', 'updated_at'])
        return True
    return False


class StaffLoanViewSet(viewsets.ModelViewSet):
    """Money lent to staff, recovered a slice each payroll."""

    queryset = StaffLoan.objects.select_related('employee', 'created_by').all()
    serializer_class = StaffLoanSerializer
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['employee', 'status']
    search_fields = ['employee__first_name', 'employee__last_name',
                     'employee__employee_code', 'reason']


class LeaveTypeViewSet(viewsets.ModelViewSet):
    queryset = LeaveType.objects.all()
    serializer_class = LeaveTypeSerializer
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['is_active', 'is_paid']
    search_fields = ['name', 'code']


class EmployeeLeaveViewSet(viewsets.ModelViewSet):
    queryset = EmployeeLeave.objects.select_related('employee', 'leave_type', 'approved_by').all()
    serializer_class = EmployeeLeaveSerializer
    permission_classes = [IsAdminOrAccountant]
    filterset_fields = ['status', 'leave_type', 'employee']
    search_fields = ['reason', 'employee__first_name']
