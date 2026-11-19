"""End-to-end integrity checks for the Staff Management module.

Runs against the live dev server so it exercises the real URL routing, auth and
serializers. Usage:
    python apps/hr/management/commands/staff_selftest.py
"""
import json
import urllib.request
import urllib.error

BASE = 'http://127.0.0.1:8000/api'
USERNAME = 'admin'
PASSWORD = 'admin123'

passed, failed = [], []


def call(method, path, body=None, token=None):
    url = f'{BASE}{path}'
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header('Content-Type', 'application/json')
    if token:
        req.add_header('Authorization', f'Bearer {token}')
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as ex:
        try:
            return ex.code, json.loads(ex.read() or b'{}')
        except Exception:
            return ex.code, {}
    except Exception as ex:
        return 0, {'error': str(ex)}


def check(name, condition, detail=''):
    (passed if condition else failed).append(name)
    print(f'{"PASS" if condition else "FAIL"}  {name}' + (f'  ({detail})' if detail else ''))


def main():
    st, login = call('POST', '/auth/login/', {'username': USERNAME, 'password': PASSWORD})
    if st != 200:
        print('Cannot log in:', st, login)
        return
    tok = login.get('access') or login.get('token')
    print(f'--- authenticated as {USERNAME} ---\n')

    # 1. auto employee code
    st, emp = call('POST', '/hr/employees/', {
        'first_name': 'Selftest', 'last_name': 'Staff', 'gender': 'M',
        'phone': '9800000099', 'joining_date': '2026-01-15',
        'employment_type': 'Permanent'}, tok)
    check('1. auto employee_code on create', st in (200, 201) and bool(emp.get('employee_code')),
          emp.get('employee_code', str(st)))
    if st not in (200, 201):
        print('aborting:', emp)
        return
    eid = emp['id']

    # 2. duplicate code rejected
    st, _ = call('POST', '/hr/employees/', {
        'employee_code': emp['employee_code'], 'first_name': 'Dup', 'last_name': 'X',
        'gender': 'F', 'phone': '9800000098', 'joining_date': '2026-01-15'}, tok)
    check('2. duplicate employee_code rejected', st == 400, f'HTTP {st}')

    # 3. multiple qualifications
    for q in ({'qualification': 'Bachelor', 'passed_year': '2015'},
              {'qualification': 'M.Ed.', 'passed_year': '2017'}):
        call('POST', '/hr/qualifications/', {**q, 'employee': eid}, tok)
    st, quals = call('GET', f'/hr/qualifications/?employee={eid}', None, tok)
    check('3. multiple qualifications per staff', len(quals.get('results', [])) == 2,
          f"{len(quals.get('results', []))} rows")

    # 4. transfer appends history AND updates current
    st, desig = call('GET', '/hr/designations/?page_size=1', None, tok)
    did = desig['results'][0]['id'] if desig.get('results') else None
    st, tr = call('POST', '/hr/transfers/', {
        'employee': eid, 'transfer_type': 'Promotion', 'new_designation': did,
        'effective_date': '2026-06-01', 'reason': 'selftest'}, tok)
    st2, after = call('GET', f'/hr/employees/{eid}/', None, tok)
    st3, hist = call('GET', f'/hr/transfers/?employee={eid}', None, tok)
    check('4. transfer logged + current designation updated',
          st in (200, 201) and after.get('designation') == did and len(hist.get('results', [])) == 1,
          f'designation={after.get("designation")} history={len(hist.get("results", []))}')

    # 5. contract date validation
    st, _ = call('POST', '/hr/contracts/', {
        'employee': eid, 'contract_number': 'BAD', 'start_date': '2026-05-01',
        'end_date': '2026-01-01'}, tok)
    check('5. contract end-before-start rejected', st == 400, f'HTTP {st}')

    # 6. valid contract
    st, c = call('POST', '/hr/contracts/', {
        'employee': eid, 'contract_number': 'C-001', 'start_date': '2026-01-01',
        'end_date': '2026-12-31', 'salary': 40000}, tok)
    check('6. contract created + days_to_expiry', st in (200, 201) and 'days_to_expiry' in c,
          f"HTTP {st} days_left={c.get('days_to_expiry')}")

    # 7. performance score computed server-side
    st, crit = call('GET', '/hr/performance-criteria/?page_size=3', None, tok)
    codes = [r['code'] for r in crit.get('results', [])]
    st, perf = call('POST', '/hr/performances/', {
        'employee': eid, 'period': 'Term 1',
        'scores': {c: 8 for c in codes}}, tok)
    check('7. overall score calculated from criteria', st in (200, 201) and float(perf.get('overall_score', 0)) > 0,
          f"overall={perf.get('overall_score')}")

    # 8. asset cannot be double-assigned
    st, asset = call('POST', '/hr/assets/', {'name': 'Laptop X', 'asset_code': 'AST-SELFTEST'}, tok)
    st2, a1 = call('POST', '/hr/asset-assignments/', {'asset': asset['id'], 'employee': eid}, tok)
    st3, a2 = call('POST', '/hr/asset-assignments/', {'asset': asset['id'], 'employee': eid}, tok)
    check('8. asset double-assignment prevented', st2 in (200, 201) and st3 == 400,
          f'first={st2} second={st3}')

    # 9. profile endpoint returns everything in one call
    st, prof = call('GET', f'/hr/employees/{eid}/profile/', None, tok)
    keys = ['employee', 'qualifications', 'documents', 'trainings', 'contracts',
            'transfers', 'performances', 'assets', 'leave_balances', 'leaves',
            'salary_history', 'payslips']
    missing = [k for k in keys if k not in prof]
    check('9. profile endpoint returns all sections', st == 200 and not missing,
          f'missing={missing}' if missing else f'{len(keys)} sections')

    # 10. exit deactivates, history preserved
    # Use an exit type that requires clearance so the clearance rows are created.
    st, types = call('GET', '/hr/exit-types/?page_size=50', None, tok)
    need_clearance = next((r['id'] for r in types.get('results', [])
                           if r.get('requires_clearance')), 1)
    st, ex = call('POST', '/hr/exits/', {
        'employee': eid, 'exit_type': need_clearance, 'last_working_date': '2026-09-01',
        'reason': 'selftest'}, tok)
    st2, emp2 = call('GET', f'/hr/employees/{eid}/', None, tok)
    st3, q2 = call('GET', f'/hr/qualifications/?employee={eid}', None, tok)
    check('10. exit deactivates, history retained',
          st in (200, 201) and emp2.get('working_status') == 'Exited'
          and emp2.get('is_active') is False and len(q2.get('results', [])) == 2,
          f'status={emp2.get("working_status")} quals={len(q2.get("results", []))}')

    # 11. clearance rows auto-created
    st, clr = call('GET', f'/hr/clearances/?exit_record={ex.get("id")}', None, tok)
    check('11. clearance records created on exit', len(clr.get('results', [])) > 0,
          f"{len(clr.get('results', []))} rows (exit_type={need_clearance})")

    # 12. DELETE deactivates rather than removing
    st, _ = call('DELETE', f'/hr/employees/{eid}/', None, tok)
    st2, listing = call('GET', '/hr/employees/?include_exited=1&search=Selftest', None, tok)
    check('12. DELETE deactivates, row kept', st in (200, 204) and len(listing.get('results', [])) == 1,
          f'HTTP {st} found={len(listing.get("results", []))}')

    # 13. exited staff hidden from default list
    st, default_list = call('GET', '/hr/employees/?search=Selftest', None, tok)
    check('13. exited staff hidden by default',
          len(default_list.get('results', [])) == 0,
          f"{len(default_list.get('results', []))} rows")

    # 14. dashboard aggregates
    st, dash = call('GET', '/hr/dashboard/', None, tok)
    need = ['total_staff', 'active_staff', 'teaching_staff', 'by_department',
            'by_gender', 'attendance_summary', 'leave_summary', 'monthly_joining_leaving']
    missing = [k for k in need if k not in dash]
    check('14. staff dashboard aggregates', st == 200 and not missing,
          f'missing={missing}' if missing else f'staff={dash.get("total_staff")}')

    # 15. settings endpoint
    st, cfg = call('GET', '/hr/settings/', None, tok)
    check('15. HR settings (id format + alert days)', st == 200 and 'staff_id_prefix' in cfg,
          f"prefix={cfg.get('staff_id_prefix')} pad={cfg.get('staff_id_padding')}")

    # cleanup
    call('DELETE', f'/hr/exits/?employee={eid}', None, tok)
    call('DELETE', f'/hr/employees/{eid}/', None, tok)

    print(f'\n=== {len(passed)} passed, {len(failed)} failed ===')
    if failed:
        for f in failed:
            print('  FAILED:', f)


if __name__ == '__main__':
    main()
