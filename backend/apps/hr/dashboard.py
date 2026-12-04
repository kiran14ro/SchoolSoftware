"""Aggregated staff dashboards and reports.

Every number here is produced by a database aggregate. The browser never
downloads a staff/attendance/document table to count or sum it - that pattern
made the main dashboard fetch 1000 rows and reduce them client-side.
"""
from datetime import timedelta

from django.db.models import Count, Q, Sum
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated

from .permissions import IsAdminOrAccountant
from rest_framework.response import Response

from .models import (
    Employee, EmployeeContract, EmployeeDocument, EmployeeExit,
    LeaveBalance, Payslip, SalaryStructure, StaffType, HRSetting,
)
from .serializers_staff import _can_view_sensitive


def _month_bounds(offset=0):
    today = timezone.localdate().replace(day=1)
    for _ in range(offset):
        today = (today - timedelta(days=1)).replace(day=1)
    nxt = (today + timedelta(days=32)).replace(day=1)
    return today, nxt


@api_view(['GET'])
@permission_classes([IsAdminOrAccountant])
def staff_dashboard(request):
    today = timezone.localdate()
    base = Employee.objects.all()
    active = base.filter(is_active=True)

    month_start, month_end = _month_bounds(0)

    # One conditional-aggregate query replaces nine separate COUNT() round-trips.
    #
    # Teaching / non-teaching normally comes from `staff_type`, but records
    # created before that field existed have it NULL and would count as neither,
    # leaving both cards at zero. For those, fall back to the designation name so
    # the split is still meaningful. This is read-only - it does not write a
    # staff_type the user never chose.
    teaching_q = (
        Q(staff_type__category='Teaching')
        | Q(staff_type__isnull=True, designation__name__iregex=r'teacher|principal|coordinator|head\s*teacher')
    )
    non_teaching_q = (
        Q(staff_type__category='Non-Teaching')
        | Q(staff_type__isnull=True, designation__name__iregex=r'assistant|officer|manager|accountant|driver|guard|helper|cleaner|librarian|reception')
    )

    totals = base.aggregate(
        total=Count('id'),
        active=Count('id', filter=Q(is_active=True)),
        inactive=Count('id', filter=Q(is_active=False)),
        teaching=Count('id', filter=Q(is_active=True) & teaching_q),
        non_teaching=Count('id', filter=Q(is_active=True) & non_teaching_q),
        male=Count('id', filter=Q(is_active=True, gender='M')),
        female=Count('id', filter=Q(is_active=True, gender='F')),
        joined_month=Count('id', filter=Q(joining_date__range=(month_start, month_end))),
        left_month=Count('id', filter=Q(exit_date__range=(month_start, month_end))),
    )

    data = {
        'total_staff': totals['total'],
        'active_staff': totals['active'],
        'inactive_staff': totals['inactive'],
        'teaching_staff': totals['teaching'],
        'non_teaching_staff': totals['non_teaching'],
        'male_staff': totals['male'],
        'female_staff': totals['female'],
        'joining_this_month': totals['joined_month'],
        'leaving_this_month': totals['left_month'],
    }

    # --- attendance (today) -------------------------------------------------
    from apps.attendance.models import Attendance
    att_today = Attendance.objects.filter(teacher__isnull=False, date=today)
    rows = list(att_today.values('status').annotate(n=Count('id')).order_by('-n'))
    by_status = {r['status']: r['n'] for r in rows}
    data['present_today'] = by_status.get('Present', 0)
    data['absent_today'] = by_status.get('Absent', 0)
    data['late_today'] = by_status.get('Late', 0)
    data['attendance_summary'] = rows

    # --- leave --------------------------------------------------------------
    from .models import EmployeeLeave
    data['leave_summary'] = [
        {'status': r['status'], 'count': r['n']}
        for r in EmployeeLeave.objects.values('status').annotate(n=Count('id')).order_by('-n')
    ]
    # Prefer approved leave overlapping today; fall back to today's attendance
    # 'Leave' marks when nobody has a leave application.
    on_leave = EmployeeLeave.objects.filter(
        status='approved', start_date__lte=today, end_date__gte=today
    ).values('employee').distinct().count()
    data['on_leave_today'] = on_leave or by_status.get('Leave', 0)

    # --- distributions ------------------------------------------------------
    data['by_department'] = [
        {'name': r['department__name'] or 'Unassigned', 'count': r['n']}
        for r in active.values('department__name').annotate(n=Count('id')).order_by('-n')
    ]
    data['by_designation'] = [
        {'name': r['designation__name'] or 'Unassigned', 'count': r['n']}
        for r in active.values('designation__name').annotate(n=Count('id')).order_by('-n')[:20]
    ]
    data['by_employment_type'] = [
        {'name': r['employment_type'] or 'Unassigned', 'count': r['n']}
        for r in active.values('employment_type').annotate(n=Count('id')).order_by('-n')
    ]
    data['by_gender'] = [
        {'name': dict(Employee.GENDER_CHOICES).get(r['gender'], r['gender'] or 'Unspecified'),
         'count': r['n']}
        for r in active.values('gender').annotate(n=Count('id')).order_by('-n')
    ]

    # --- 12-month joining / leaving ----------------------------------------
    # Two grouped queries instead of one COUNT per month per column (26 queries).
    from django.db.models.functions import ExtractMonth, ExtractYear
    months = []
    for i in range(11, -1, -1):
        s, e = _month_bounds(i)
        months.append((s.year, s.month, s.strftime('%b %Y')))

    joined = {
        (r['y'], r['m']): r['n']
        for r in base.annotate(y=ExtractYear('joining_date'), m=ExtractMonth('joining_date'))
        .values('y', 'm').annotate(n=Count('id'))
    }
    left = {
        (r['y'], r['m']): r['n']
        for r in base.annotate(y=ExtractYear('exit_date'), m=ExtractMonth('exit_date'))
        .values('y', 'm').annotate(n=Count('id'))
    }
    data['monthly_joining_leaving'] = [
        {'month': label, 'joined': joined.get((y, m), 0), 'left': left.get((y, m), 0)}
        for (y, m, label) in months
    ]

    # --- birthdays / anniversaries -----------------------------------------
    # One OR'd query for the whole week rather than one query per day.
    week = [today + timedelta(days=off) for off in range(7)]
    bday_qs = Q()
    for d in week:
        bday_qs |= Q(date_of_birth__month=d.month, date_of_birth__day=d.day)
    week_birthdays = list(
        active.filter(bday_qs).select_related('designation')[:200])
    todays_md = (today.month, today.day)

    def birthday_row(e, d):
        return {
            'id': e.id, 'name': e.full_name, 'employee_code': e.employee_code,
            'photo': e.photo.url if e.photo else None,
            'designation': e.designation.name if e.designation else '',
            'date': f'{d.day:02d}-{d.month:02d}',
        }

    todays = [e for e in week_birthdays
              if (e.date_of_birth.month, e.date_of_birth.day) == todays_md]
    data['birthdays_today'] = [birthday_row(e, today) for e in todays]
    data['birthdays_week'] = [birthday_row(e, today) for e in week_birthdays]
    data['anniversaries'] = [
        {'id': e.id, 'name': e.full_name, 'employee_code': e.employee_code,
         'photo': e.photo.url if e.photo else None,
         'years': today.year - e.joining_date.year}
        for e in active.filter(joining_date__month=today.month,
                               joining_date__day=today.day).select_related('designation')[:50]
    ]

    # --- expiry alerts ------------------------------------------------------
    cfg = HRSetting.load()
    soon = today + timedelta(days=cfg.document_expiry_alert_days)
    data['expiring_documents'] = [
        {'id': d.id, 'employee': d.employee.full_name, 'employee_code': d.employee.employee_code,
         'document_type': d.document_type.name, 'expiry_date': d.expiry_date,
         'days_left': (d.expiry_date - today).days}
        for d in EmployeeDocument.objects.select_related('employee', 'document_type')
        .filter(expiry_date__lte=soon, expiry_date__gte=today).order_by('expiry_date')[:25]
    ]
    data['expired_documents'] = [
        {'id': d.id, 'employee': d.employee.full_name, 'employee_code': d.employee.employee_code,
         'document_type': d.document_type.name, 'expiry_date': d.expiry_date}
        for d in EmployeeDocument.objects.select_related('employee', 'document_type')
        .filter(expiry_date__lt=today).order_by('expiry_date')[:25]
    ]
    csoon = today + timedelta(days=cfg.contract_expiry_alert_days)
    data['expiring_contracts'] = [
        {'id': c.id, 'employee': c.employee.full_name, 'employee_code': c.employee.employee_code,
         'end_date': c.end_date, 'days_left': (c.end_date - today).days}
        for c in EmployeeContract.objects.select_related('employee')
        .filter(end_date__lte=csoon, end_date__gte=today).order_by('end_date')[:25]
    ]
    data['expiring_licenses'] = [
        {'id': e.id, 'employee': e.full_name, 'employee_code': e.employee_code,
         'license_no': e.license_no, 'expiry_date': e.license_expiry_date}
        for e in active.exclude(license_no='').exclude(license_expiry_date__isnull=True)
        .filter(license_expiry_date__lte=csoon).order_by('license_expiry_date')[:25]
    ]

    # --- payroll ------------------------------------------------------------
    if _can_view_sensitive(request):
        year = timezone.now().year
        data['salary_summary'] = {
            'employees_on_structure': SalaryStructure.objects.filter(is_active=True)
            .values('employee').distinct().count(),
            'total_payroll': Payslip.objects.filter(year=year, status__in=['Generated', 'Paid'])
            .aggregate(t=Sum('net_pay'))['t'] or 0,
            'payslips_ytd': Payslip.objects.filter(year=year).count(),
            'advance_taken': 0,
        }
    else:
        data['salary_summary'] = {}

    return Response(data)


@api_view(['GET'])
@permission_classes([IsAdminOrAccountant])
def staff_reports(request):
    """Grouped report data. One request per report, each already aggregated."""
    from .models import EmployeeLeave, EmployeeTraining, EmployeeTransfer
    report = request.query_params.get('report', 'staff_list')
    start = request.query_params.get('from_date')
    end = request.query_params.get('to_date')

    qs = Employee.objects.select_related('department', 'designation', 'staff_type')

    def window(q, field):
        if start:
            q = q.filter(**{f'{field}__gte': start})
        if end:
            q = q.filter(**{f'{field}__lte': end})
        return q

    def group(field, label_field=None):
        """Group staff by a relation or a plain column.

        `values()` keys a relation group by the related column, so follow the
        FK and select `department__name` rather than `department`.
        """
        model_field = Employee._meta.get_field(field)
        if model_field.is_relation:
            key = f'{field}__name'
            name = lambda r: r.get(key) or 'Unassigned'  # noqa: E731
        else:
            key = field
            name = lambda r: r.get(key) or 'Unassigned'  # noqa: E731
        return [
            {'name': name(r), 'count': r['n']}
            for r in qs.values(key).annotate(n=Count('id')).order_by('-n')
        ]

    if report == 'staff_list':
        return Response({'rows': [
            {'employee_code': e.employee_code, 'name': e.full_name, 'gender': e.gender,
             'department': e.department.name if e.department else '',
             'designation': e.designation.name if e.designation else '',
             'joining_date': e.joining_date, 'status': e.working_status,
             'phone': e.phone, 'email': e.email}
            for e in qs.order_by('employee_code')
        ]})

    if report == 'active_staff':
        return Response({'rows': [
            {'employee_code': e.employee_code, 'name': e.full_name,
             'department': e.department.name if e.department else '',
             'designation': e.designation.name if e.designation else '',
             'joining_date': e.joining_date}
            for e in qs.filter(is_active=True).order_by('employee_code')
        ]})

    if report == 'inactive_staff':
        return Response({'rows': [
            {'employee_code': e.employee_code, 'name': e.full_name,
             'working_status': e.working_status, 'exit_date': e.exit_date}
            for e in qs.filter(is_active=False).order_by('employee_code')
        ]})

    if report == 'department_wise':
        return Response({'groups': group('department')})

    if report == 'designation_wise':
        return Response({'groups': group('designation')})

    if report == 'gender_wise':
        return Response({'groups': [
            {'name': dict(Employee.GENDER_CHOICES).get(r['gender'], r['gender'] or '—'), 'count': r['n']}
            for r in qs.values('gender').annotate(n=Count('id')).order_by('-n')
        ]})

    if report == 'employment_type_wise':
        return Response({'groups': group('employment_type')})

    if report == 'joining_report':
        return Response({'rows': [
            {'employee_code': e.employee_code, 'name': e.full_name,
             'department': e.department.name if e.department else '',
             'joining_date': e.joining_date, 'joining_date_bs': e.joining_date_bs}
            for e in window(qs, 'joining_date').order_by('-joining_date')
        ]})

    if report == 'exit_report':
        return Response({'rows': [
            {'employee_code': x.employee.employee_code, 'name': x.employee.full_name,
             'exit_type': x.exit_type.name, 'last_working_date': x.last_working_date,
             'reason': x.reason, 'settlement_paid': x.settlement_paid}
            for x in EmployeeExit.objects.select_related('employee', 'exit_type')
            .filter(last_working_date__gte=start or '1900-01-01',
                    last_working_date__lte=end or '2999-12-31')
            .order_by('-last_working_date')
        ]})

    if report == 'leave_report':
        return Response({'rows': [
            {'employee_code': l.employee.employee_code, 'name': l.employee.full_name,
             'leave_type': l.leave_type.name, 'start_date': l.start_date,
             'end_date': l.end_date, 'total_days': l.total_days, 'status': l.status}
            for l in EmployeeLeave.objects.select_related('employee', 'leave_type')
            .filter(start_date__gte=start or '1900-01-01', start_date__lte=end or '2999-12-31')
            .order_by('-start_date')
        ]})

    if report == 'leave_balance_report':
        return Response({'rows': [
            {'employee_code': b.employee.employee_code, 'name': b.employee.full_name,
             'leave_type': b.leave_type.name, 'entitled': b.entitled_days,
             'used': b.used_days, 'pending': b.pending_days, 'remaining': b.remaining_days}
            for b in LeaveBalance.objects.select_related('employee', 'leave_type')
        ]})

    if report == 'qualification_report':
        from .models import EmployeeQualification
        return Response({'rows': [
            {'employee_code': q.employee.employee_code, 'name': q.employee.full_name,
             'qualification': q.qualification, 'board_university': q.board_university,
             'passed_year': q.passed_year, 'division_gpa': q.division_gpa}
            for q in EmployeeQualification.objects.select_related('employee')
        ]})

    if report == 'training_report':
        return Response({'rows': [
            {'employee_code': t.employee.employee_code, 'name': t.employee.full_name,
             'training': t.name, 'organizer': t.organizer, 'start_date': t.start_date,
             'duration_hours': t.duration_hours}
            for t in EmployeeTraining.objects.select_related('employee')
        ]})

    if report == 'contract_expiry_report':
        return Response({'rows': [
            {'employee_code': c.employee.employee_code, 'name': c.employee.full_name,
             'contract_number': c.contract_number, 'end_date': c.end_date,
             'days_left': (c.end_date - timezone.localdate()).days}
            for c in EmployeeContract.objects.select_related('employee').order_by('end_date')
        ]})

    if report == 'document_expiry_report':
        return Response({'rows': [
            {'employee_code': d.employee.employee_code, 'name': d.employee.full_name,
             'document_type': d.document_type.name, 'expiry_date': d.expiry_date,
             'expired': d.expiry_date < timezone.localdate()}
            for d in EmployeeDocument.objects.select_related('employee', 'document_type')
            .order_by('expiry_date')
        ]})

    if report == 'performance_report':
        from .models import PerformanceEvaluation
        return Response({'rows': [
            {'employee_code': p.employee.employee_code, 'name': p.employee.full_name,
             'period': p.period, 'overall_score': p.overall_score,
             'evaluator': p.evaluator.full_name if p.evaluator else ''}
            for p in PerformanceEvaluation.objects.select_related('employee', 'evaluator')
        ]})

    if report == 'promotion_transfer_report':
        return Response({'rows': [
            {'employee_code': t.employee.employee_code, 'name': t.employee.full_name,
             'transfer_type': t.transfer_type,
             'previous': t.previous_designation.name if t.previous_designation else '',
             'new': t.new_designation.name if t.new_designation else '',
             'effective_date': t.effective_date, 'reason': t.reason}
            for t in EmployeeTransfer.objects.select_related(
                'employee', 'previous_designation', 'new_designation').order_by('-effective_date')
        ]})

    if report == 'asset_report':
        from .models import AssetAssignment
        return Response({'rows': [
            {'asset_code': a.asset.asset_code, 'asset': a.asset.name,
             'employee_code': a.employee.employee_code, 'name': a.employee.full_name,
             'assigned_date': a.assigned_date, 'returned_date': a.returned_date,
             'condition': a.condition_on_assign}
            for a in AssetAssignment.objects.select_related('asset', 'employee')
        ]})

    if report == 'attendance_report':
        from apps.attendance.models import Attendance
        return Response({'rows': [
            {'employee_code': a.teacher.employee_code, 'name': a.teacher.full_name,
             'date': a.date, 'status': a.status, 'check_in': a.check_in, 'check_out': a.check_out}
            for a in Attendance.objects.filter(teacher__isnull=False)
            .select_related('teacher')
            .filter(date__gte=start or '1900-01-01', date__lte=end or '2999-12-31')
            .order_by('-date')[:1000]
        ]})

    if report == 'salary_report':
        if not _can_view_sensitive(request):
            return Response({'rows': [], 'restricted': True})
        return Response({'rows': [
            {'employee_code': s.employee.employee_code, 'name': s.employee.full_name,
             'effective_from': s.effective_from, 'basic_salary': s.basic_salary,
             'gross_salary': s.gross_salary, 'net_salary': s.net_salary}
            for s in SalaryStructure.objects.select_related('employee')
            .order_by('employee__employee_code', '-effective_from')
        ]})

    return Response({'error': f'Unknown report: {report}'}, status=400)
