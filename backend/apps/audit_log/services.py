"""Centralized audit logging service.

All modules should call record_audit(...) to write structured AuditLog rows.
This is the single audit-write entry point for the whole system.
"""
import time


def _device_meta(user_agent):
    ua = user_agent or ''
    ua_lower = ua.lower()
    browser = ''
    if 'edg/' in ua_lower:
        browser = 'Edge'
    elif 'chrome/' in ua_lower and 'chromium' in ua_lower:
        browser = 'Chromium'
    elif 'chrome/' in ua_lower:
        browser = 'Chrome'
    elif 'firefox/' in ua_lower:
        browser = 'Firefox'
    elif 'safari/' in ua_lower:
        browser = 'Safari'
    elif 'opera/' in ua_lower or 'opr/' in ua_lower:
        browser = 'Opera'

    os_name = ''
    if 'windows' in ua_lower:
        os_name = 'Windows'
    elif 'android' in ua_lower:
        os_name = 'Android'
    elif 'iphone' in ua_lower or 'ipad' in ua_lower:
        os_name = 'iOS'
    elif 'mac os' in ua_lower or 'macintosh' in ua_lower:
        os_name = 'macOS'
    elif 'linux' in ua_lower:
        os_name = 'Linux'

    device = 'Desktop'
    if 'mobile' in ua_lower:
        device = 'Mobile'
    elif 'tablet' in ua_lower or 'ipad' in ua_lower:
        device = 'Tablet'

    return browser, os_name, device


def record_audit(*, user=None, action='OTHER', module='FINANCE', model_name='',
                 record_type='', object_id='', object_repr='', changes=None,
                 before_data=None, after_data=None, description='', remarks='',
                 request=None, response_status=None, execution_time=None):
    """Write an AuditLog row. Any caller in any app may use this helper."""
    from .models import AuditLog

    user_agent = ''
    ip_address = None
    request_url = ''
    http_method = ''
    if request is not None:
        user_agent = request.META.get('HTTP_USER_AGENT', '') or ''
        ip_address = request.META.get('REMOTE_ADDR')
        request_url = request.get_full_path()[:500]
        http_method = request.method

    browser, os_name, device = _device_meta(user_agent)
    if execution_time is None and request is not None:
        start = getattr(request, '_income_start_time', None)
        if start is not None:
            execution_time = round((time.time() - start) * 1000, 2)

    AuditLog.objects.create(
        user=user,
        user_name=(user.full_name if user else '') or (user.username if user else ''),
        user_role=user.role if user else '',
        action=action,
        module=module,
        model_name=model_name or '',
        record_type=record_type or '',
        object_id=str(object_id or ''),
        object_repr=object_repr or '',
        changes=changes,
        before_data=before_data,
        after_data=after_data,
        ip_address=ip_address,
        user_agent=user_agent,
        browser=browser,
        os=os_name,
        device=device,
        request_url=request_url,
        http_method=http_method,
        response_status=response_status,
        execution_time=execution_time,
        description=description or '',
        remarks=remarks or '',
    )
    return True