"""Verify the Staff section is closed to non-admin roles at the API level.

The sidebar hiding the section is cosmetic; this checks the API actually
refuses TEACHER, STAFF and STUDENT, while ADMIN and ACCOUNTANT pass.
"""
import json
import os
import sys
import urllib.request
import urllib.error

BASE = 'http://127.0.0.1:8000/api'

ENDPOINTS = [
    '/hr/employees/?page_size=1',
    '/hr/dashboard/',
    '/hr/departments/',
    '/hr/designations/',
    '/hr/qualifications/',
    '/hr/staff-documents/',
    '/hr/contracts/',
    '/hr/exits/',
    '/hr/assets/',
    '/hr/reports/?report=staff_list',
]

USERS = [
    ('admin', 'admin123', 'ADMIN', True),
    ('acct_viewer', 'viewer123', 'ACCOUNTANT', True),
    ('hr_viewer', 'viewer123', 'TEACHER', False),
    ('staff_viewer', 'viewer123', 'STAFF', False),
    ('student1', 'student123', 'STUDENT', False),
]


def ensure_fixtures():
    """Create the viewer accounts this check needs, so it does not depend on
    someone having run setup by hand first."""
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
    # This file lives deep under apps/, so the project root is not on sys.path
    # when it is run directly. Put it back.
    root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))
    if root not in sys.path:
        sys.path.insert(0, root)
    import django
    django.setup()
    from apps.accounts.models import User
    for name, pw, role, _ in USERS:
        if name == 'admin':
            continue  # the real admin account
        u, _created = User.objects.get_or_create(username=name, defaults={'role': role})
        u.role = role
        u.set_password(pw)
        u.is_superuser = False
        u.is_staff = False
        u.save()
    print('test viewer accounts ready')


def call(method, path, body=None, token=None):
    r = urllib.request.Request(f'{BASE}{path}',
                               data=json.dumps(body).encode() if body is not None else None,
                               method=method)
    r.add_header('Content-Type', 'application/json')
    if token:
        r.add_header('Authorization', f'Bearer {token}')
    try:
        with urllib.request.urlopen(r, timeout=30) as x:
            return x.status, json.loads(x.read() or b'{}')
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read() or b'{}')
        except Exception:
            return e.code, {}
    except Exception as e:
        return 0, {'error': str(e)}


def main():
    ensure_fixtures()
    ok = True
    print('role          endpoint                          result      expected')
    print('-' * 76)
    for username, password, role, should_pass in USERS:
        st, login = call('POST', '/auth/login/', {'username': username, 'password': password})
        if st != 200:
            print(f'{role:<13} LOGIN FAILED ({st})')
            ok = False
            continue
        tok = login.get('access') or login.get('token')
        passed = 0
        denied = 0
        wrong = []
        for ep in ENDPOINTS:
            st, _ = call('GET', ep, None, tok)
            if st in (200, 201):
                passed += 1
            elif st in (401, 403):
                denied += 1
            else:
                wrong.append(f'{ep}->{st}')
            if should_pass and st not in (200, 201):
                ok = False
            if not should_pass and st in (200, 201):
                ok = False
        status = f'{passed} open / {denied} denied'
        verdict = 'OK' if not wrong else 'ERR ' + ','.join(wrong)
        print(f'{role:<13} {"all " + str(len(ENDPOINTS)) + " endpoints":<32} {status:<12} {verdict}')

    print()
    print('RESULT:', 'PASS - staff section open to admin/accountant only'
          if ok else 'FAIL - access control wrong')
    return 0 if ok else 1


if __name__ == '__main__':
    raise SystemExit(main())
