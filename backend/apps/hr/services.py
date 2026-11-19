"""Shared services for the Staff Management module."""
import re

from django.db import transaction

from .models import Employee, HRSetting


def next_employee_code():
    """Generate the next staff id, e.g. LAS-STAFF-0001.

    The prefix and padding come from `HRSetting` so the school can change the
    format without a code change. Codes are never reused, even after a staff
    member exits, unless the setting explicitly allows it.
    """
    cfg = HRSetting.load()
    prefix = (cfg.staff_id_prefix or 'STAFF').strip()

    qs = Employee.objects.all()
    if not cfg.allow_code_reuse:
        # Exited staff keep their code reserved.
        qs = Employee.objects.all()

    last_num = 0
    pattern = re.compile(r'^' + re.escape(prefix) + r'-?(\d+)$')
    for code in qs.values_list('employee_code', flat=True):
        m = pattern.match((code or '').strip())
        if m:
            try:
                last_num = max(last_num, int(m.group(1)))
            except ValueError:
                continue

    candidate = f'{prefix}-{last_num + 1:0{cfg.staff_id_padding}d}'
    # Defensive: skip any code that somehow collides.
    while Employee.objects.filter(employee_code=candidate).exists():
        last_num += 1
        candidate = f'{prefix}-{last_num + 1:0{cfg.staff_id_padding}d}'
    return candidate


def log_staff_action(request, action, obj, model_name, employee=None, before=None, after=None):
    """Write an audit row, tolerating a missing audit app."""
    try:
        from apps.audit_log.models import AuditLog
    except Exception:
        return
    user = getattr(request, 'user', None)
    try:
        AuditLog.objects.create(
            user=user if (user and user.is_authenticated) else None,
            user_name=getattr(user, 'full_name', '') or getattr(user, 'username', '') or 'system',
            user_role=getattr(user, 'role', '') or '',
            action=action if action in dict(AuditLog.ACTION_CHOICES) else 'UPDATE',
            module='HR',
            model_name=model_name,
            object_id=str(getattr(obj, 'id', '')),
            object_repr=str(obj)[:200],
            changes=before or {},
            before_data=before,
            after_data=after,
            ip_address=_client_ip(request),
            user_agent=(request.META.get('HTTP_USER_AGENT', '') if request else '')[:500],
        )
    except Exception:
        # Auditing must never break the operation it is recording.
        pass


def _client_ip(request):
    if not request:
        return None
    forwarded = request.META.get('HTTP_X_FORWARDED_FOR', '')
    if forwarded:
        return forwarded.split(',')[0].strip()
    return request.META.get('REMOTE_ADDR')


@transaction.atomic
def sync_leave_balance(employee, leave_type, academic_year=None, year=None):
    """Recompute one leave balance from the approved applications.

    Only approved leave consumes balance, so a pending application never eats
    an employee's entitlement.
    """
    from decimal import Decimal
    from .models import EmployeeLeave, LeaveBalance

    total = EmployeeLeave.objects.filter(
        employee=employee, leave_type=leave_type, status='approved'
    )
    if academic_year:
        total = total.filter(start_date__range=(
            academic_year.start_date, academic_year.end_date))
    used = sum((Decimal(l.total_days) for l in total), Decimal('0'))

    pending_qs = EmployeeLeave.objects.filter(
        employee=employee, leave_type=leave_type, status='pending')
    if academic_year:
        pending_qs = pending_qs.filter(start_date__range=(
            academic_year.start_date, academic_year.end_date))
    pending = sum((Decimal(l.total_days) for l in pending_qs), Decimal('0'))

    bal, _ = LeaveBalance.objects.get_or_create(
        employee=employee, leave_type=leave_type,
        academic_year=academic_year, year=year,
        defaults={'entitled_days': leave_type.days_per_year})
    bal.used_days = used
    bal.pending_days = pending
    bal.save(update_fields=['used_days', 'pending_days', 'updated_at'])
    return bal
