import json, urllib.request, urllib.error

BASE = 'http://127.0.0.1:8000/api'


def call(m, p, b=None, t=None):
    r = urllib.request.Request(f'{BASE}{p}',
                               data=json.dumps(b).encode() if b is not None else None, method=m)
    r.add_header('Content-Type', 'application/json')
    if t:
        r.add_header('Authorization', f'Bearer {t}')
    try:
        with urllib.request.urlopen(r, timeout=30) as x:
            return x.status, json.loads(x.read() or b'{}')
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read() or b'{}')
        except Exception:
            return e.code, {}


SENS = ['bank_name', 'bank_account_no', 'pan_no', 'pf_no', 'ssf_no', 'cit_no', 'salary',
        'net_salary', 'bank_account_holder', 'bank_account_type', 'bank_branch', 'current_salary']

st, l = call('POST', '/auth/login/', {'username': 'hr_viewer', 'password': 'viewer123'})
tok = l.get('access') or l.get('token')
st, l2 = call('POST', '/auth/login/', {'username': 'admin', 'password': 'admin123'})
tok2 = l2.get('access')

def walk_keys(node, found=None, path=''):
    """Collect actual data KEYS, so a key named `salary_history` is not
    mistaken for a leaked `salary` value."""
    if found is None:
        found = set()
    if isinstance(node, dict):
        for k, v in node.items():
            if k in SENS:
                found.add(f'{path}.{k}')
            walk_keys(v, found, f'{path}.{k}')
    elif isinstance(node, list):
        for v in node:
            walk_keys(v, found, path + '[]')
    return found


st, emp = call('GET', '/hr/employees/?page_size=1', None, tok2)
eid = emp['results'][0]['id']

# hr_viewer is a TEACHER granted `view_staff` through the RBAC tables, so it can
# enter the staff section but must still never see salary/bank fields. Without
# that grant the whole section is closed to it - see staff_accesscheck.
print('=== TEACHER with a view_staff grant (entered via RBAC, not role) ===')
st, probe = call('GET', f'/hr/employees/{eid}/', None, tok)
if st not in (200, 201):
    print(f'  could not enter the section (HTTP {st}) - grant not applied')
else:
    leaks = {}
    endpoints = [
        ('employee detail', f'/hr/employees/{eid}/'),
        ('employee profile', f'/hr/employees/{eid}/profile/'),
        ('employee list', '/hr/employees/?page_size=5'),
        ('contracts', '/hr/contracts/?page_size=5'),
        ('qualifications', '/hr/qualifications/?page_size=5'),
        ('dashboard', '/hr/dashboard/'),
        ('salary report', '/hr/reports/?report=salary_report'),
    ]
    for name, path in endpoints:
        st, d = call('GET', path, None, tok)
        found = walk_keys(d)
        leaks[name] = found
        print(f'  {name:18s} {sorted(found) if found else "NONE"}')

    total = sum(len(v) for v in leaks.values())
    print()
    print('RESULT:', 'PASS - zero sensitive keys in any response'
          if total == 0 else f'FAIL - {total} leaks')

print()
print('=== admin still gets the data ===')
st, a = call('GET', f'/hr/employees/{eid}/', None, tok2)
print('  admin detail has:', [f for f in SENS if f in a])

print()
print('=== list serializer exposes directory columns? ===')
st, l1 = call('GET', '/hr/employees/?page_size=1', None, tok2)
row = l1['results'][0]
for k in ('staff_type_name', 'staff_type_category', 'working_status'):
    print(f'  {k}: {row.get(k, "<<MISSING>>")}')
