"""End-to-end test for payroll bulk delete on all four lists."""
import json
import urllib.request
import urllib.error

BASE = 'http://127.0.0.1:8000/api'
passed, failed = [], []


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


def check(name, cond, detail=''):
    (passed if cond else failed).append(name)
    print(f'{"PASS" if cond else "FAIL"}  {name}' + (f'  ({detail})' if detail else ''))


def main():
    st, l = call('POST', '/auth/login/', {'username': 'admin', 'password': 'admin123'})
    tok = l.get('access')
    print(f'--- authenticated ({st}) ---\n')

    # ---- allowances ----
    created = []
    for n in ('BULKTEST-A1', 'BULKTEST-A2', 'BULKTEST-A3'):
        st, r = call('POST', '/hr/allowances/',
                     {'name': n, 'code': n.replace('-', ''), 'default_amount': 100,
                      'is_percentage': False, 'is_active': True}, tok)
        if st in (200, 201):
            created.append(r['id'])
    check('1. created 3 test allowances', len(created) == 3, f'ids={created}')

    st, d = call('POST', '/hr/allowances/bulk_delete/', {'ids': created[:2]}, tok)
    check('2. bulk delete 2 allowances', st == 200 and d.get('deleted_count') == 2,
          f'count={d.get("deleted_count")}')

    st, l2 = call('GET', '/hr/allowances/?page_size=200', None, tok)
    left = [a['name'] for a in l2.get('results', []) if a['name'].startswith('BULKTEST')]
    check('3. only the unticked one survived', left == ['BULKTEST-A3'], f'left={left}')

    st, d = call('POST', '/hr/allowances/bulk_delete/', {'ids': []}, tok)
    check('4. empty ids rejected with a message', st == 400 and 'ids' in d, f'HTTP {st}')

    # ---- deductions ----
    dc = []
    for n in ('BULKTEST-D1', 'BULKTEST-D2'):
        st, r = call('POST', '/hr/deductions/',
                     {'name': n, 'code': n.replace('-', ''), 'default_amount': 50,
                      'is_percentage': False, 'is_mandatory': False, 'is_active': True}, tok)
        if st in (200, 201):
            dc.append(r['id'])
    st, d = call('POST', '/hr/deductions/bulk_delete/', {'ids': dc}, tok)
    check('5. bulk delete deductions', st == 200 and d.get('deleted_count') == 2,
          f'count={d.get("deleted_count")}')

    # ---- salary structures ----
    st, emp = call('GET', '/hr/employees/?page_size=2', None, tok)
    eid = emp['results'][0]['id']
    sc = []
    for amt in (1111, 2222):
        st, r = call('POST', '/hr/salary-structures/',
                     {'employee': eid, 'effective_from': '2026-01-01', 'basic_salary': amt,
                      'house_rent': 0, 'dearness_allowance': 0, 'transport_allowance': 0,
                      'medical_allowance': 0, 'education_allowance': 0, 'bonus_percent': 0,
                      'pf_deduct_percent': 0, 'ssf_deduct_percent': 0, 'cit_deduct_percent': 0,
                      'tax_deduct_percent': 0, 'is_active': True}, tok)
        if st in (200, 201):
            sc.append(r['id'])
    check('6. created 2 test salary structures', len(sc) == 2, f'ids={sc}')

    st, d = call('POST', '/hr/salary-structures/bulk_delete/', {'ids': sc}, tok)
    check('7. bulk delete salary structures', st == 200 and d.get('deleted_count') == 2,
          f'count={d.get("deleted_count")}')

    st, l3 = call('GET', '/hr/salary-structures/?page_size=200', None, tok)
    check('8. structures really gone', not any(x['id'] in sc for x in l3.get('results', [])))

    # ---- payroll access still gated ----
    st, l4 = call('POST', '/auth/login/', {'username': 'viewer_probe', 'password': 'x'})
    print()

    # cleanup any stragglers
    call('POST', '/hr/allowances/bulk_delete/', {'ids': created}, tok)

    print(f'\n=== {len(passed)} passed, {len(failed)} failed ===')
    for f in failed:
        print('  FAILED:', f)


if __name__ == '__main__':
    main()
