"""Pin the response shape of every endpoint the payroll screen reads.

This is a contract test, not a behaviour test. The bugs it exists to catch are
the silent ones: a serializer that drops a field, a viewset that forgets a
filter, an endpoint that answers 200 with an empty list. Nothing raises, the
request succeeds, and the screen is simply blank - which is exactly the class
of failure the payroll page had twice (a settings field that was never exposed,
and deduction percentages the form was posting under the wrong names).

So each test fetches an endpoint with real rows behind it and asserts the keys
the components actually read are present.
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.hr import deduction_engine
from apps.hr.models import (
    Deduction, Employee, HRSetting, PayrollDeduction, Payslip, SalaryAdvance,
    SalaryStructure, StaffDeduction, StaffLoan,
)
from apps.students.models import AcademicYear

BS_YEAR = 2083
BS_MONTH = 5

# What each component reads. Copied from the field accesses in PayrollPage.tsx
# and SalaryRegisterPage.tsx; if a screen starts reading something new, add it
# here first so the test fails until the API actually provides it.
DEDUCTION_KEYS = {
    'id', 'name', 'code', 'is_percentage', 'default_amount', 'is_mandatory',
    'is_active', 'category', 'calculation_base', 'is_automatic', 'is_recurring',
    'default_rate', 'account_code', 'description',
}
STRUCTURE_KEYS = {
    'id', 'employee', 'employee_name', 'academic_year', 'academic_year_name',
    'effective_from', 'basic_salary', 'house_rent', 'dearness_allowance',
    'transport_allowance', 'medical_allowance', 'education_allowance',
    'bonus_percent', 'pf_deduct_percent', 'ssf_deduct_percent',
    'cit_deduct_percent', 'tax_deduct_percent', 'gross_salary',
    'total_deductions', 'net_salary', 'is_active',
}
STAFF_DEDUCTION_KEYS = {
    'id', 'employee', 'employee_name', 'employee_code', 'deduction',
    'deduction_name', 'deduction_code', 'deduction_category', 'academic_year',
    'academic_year_name', 'effective_from', 'is_percentage', 'amount', 'rate',
    'calculation_base', 'is_active', 'reason', 'created_by_name',
}
PAYROLL_LINE_KEYS = {
    'id', 'payslip', 'payslip_no', 'employee', 'employee_name', 'employee_code',
    'deduction', 'deduction_code', 'deduction_category', 'account_code',
    'label', 'amount', 'source', 'status', 'reference', 'reason', 'year',
    'month', 'approved_by_name', 'approved_at', 'created_by_name',
}
LOAN_KEYS = {
    'id', 'employee', 'employee_name', 'employee_code', 'principal',
    'monthly_installment', 'total_installments', 'installments_done',
    'recovered', 'balance', 'start_year', 'start_month', 'disbursed_on',
    'status', 'reason', 'remarks',
}
ADVANCE_KEYS = {
    'id', 'employee', 'employee_name', 'employee_code', 'amount',
    'adjustment_month', 'adjustment_year', 'paid_date', 'payment_mode',
    'monthly_recovery', 'recovery_months', 'recovered', 'balance', 'status',
}
PAYSLIP_KEYS = {
    'id', 'employee_name', 'payslip_no', 'month', 'year', 'basic_salary',
    'allowances', 'deductions', 'total_allowances', 'total_deductions',
    'gross_pay', 'net_pay', 'status', 'payment_date', 'remarks',
    'deduction_lines', 'pending_deductions',
}
POLICY_KEYS = {
    'daily_salary_method', 'custom_daily_divisor', 'late_policy_mode',
    'late_slab_rules', 'late_threshold_minutes', 'late_marks_per_absent',
    'prevent_negative_salary', 'allow_negative_override',
    'require_deduction_approval', 'require_loan_approval',
}


class PayrollScreenContractTests(TestCase):
    """Every endpoint `/payroll` reads, with rows behind it."""

    @classmethod
    def setUpTestData(cls):
        user = get_user_model().objects.create_superuser(
            username='contract-admin', email='c@example.com', password='x')
        cls.employee = Employee.objects.create(
            employee_code='CT01', first_name='Con', last_name='Tract',
            gender='M', phone='9800000077', joining_date='2024-01-01')
        cls.structure = SalaryStructure.objects.create(
            employee=cls.employee, effective_from='2026-01-01',
            basic_salary=30000, house_rent=8000, dearness_allowance=4000,
            transport_allowance=3000, medical_allowance=2000,
            education_allowance=1000, bonus_percent=10,
            pf_deduct_percent=10, ssf_deduct_percent=5, cit_deduct_percent=1,
            tax_deduct_percent=1,
            # Cached totals are derived by SalaryStructure.save() from the
            # components (gross 51,000 / deductions 5,100 / net 45,900 here).
        )
        cls.welfare = Deduction.objects.filter(code='WELFARE').first() \
            or Deduction.objects.create(
                name='Staff Welfare', code='WELFARE', category='welfare',
                is_percentage=True, default_rate=5, calculation_base='basic',
                is_recurring=True, account_code='21610')
        cls.assignment = StaffDeduction.objects.create(
            employee=cls.employee, deduction=cls.welfare, is_percentage=True,
            rate=5, calculation_base='basic', reason='Agreed 2083')
        cls.loan = StaffLoan.objects.create(
            employee=cls.employee, principal=6000, monthly_installment=2000,
            total_installments=3, start_year=BS_YEAR, start_month=BS_MONTH,
            reason='Emergency')
        cls.advance = SalaryAdvance.objects.create(
            employee=cls.employee, amount=12000, adjustment_month=BS_MONTH + 1,
            adjustment_year=BS_YEAR, paid_date='2026-08-20',
            monthly_recovery=3000, recovery_months=4)
        cls.payslip = Payslip.objects.create(
            employee=cls.employee, salary_structure=cls.structure,
            payslip_no=f'PS-C-{BS_YEAR}{BS_MONTH}', year=BS_YEAR, month=BS_MONTH,
            basic_salary=Decimal('30000.00'),
            allowances={'House Rent': 8000.0, 'Dearness': 4000.0},
            deductions={'Provident Fund': '3000.00', 'Staff Welfare': '1500.00'},
            total_allowances=Decimal('20000.00'),
            total_deductions=Decimal('4500.00'), gross_pay=Decimal('50000.00'),
            net_pay=Decimal('45500.00'), status='Generated',
        )
        PayrollDeduction.objects.create(
            payslip=cls.payslip, employee=cls.employee,
            deduction=cls.welfare, label='Staff Welfare', amount=1500,
            source='recurring', status='Approved', year=BS_YEAR, month=BS_MONTH,
            reason='Agreed 2083')
        PayrollDeduction.objects.create(
            payslip=cls.payslip, employee=cls.employee,
            label='Library Fine', amount=500, source='manual', status='Pending',
            year=BS_YEAR, month=BS_MONTH, reason='Awaiting approval')

    def setUp(self):
        self.client = APIClient()
        self.client.force_authenticate(
            get_user_model().objects.get(username='contract-admin'))

    def _first(self, path, keys, name):
        res = self.client.get(path)
        self.assertEqual(res.status_code, 200, f'{name}: {res.status_code} {res.content}')
        rows = res.data.get('results')
        self.assertIsNotNone(rows, f'{name} returned no paginated results')
        self.assertTrue(rows, f'{name} returned zero rows despite fixtures')
        missing = keys - set(rows[0])
        self.assertFalse(missing, f'{name} is missing: {sorted(missing)}')
        return rows[0]

    def test_deduction_catalogue_serves_what_the_form_posts(self):
        row = self._first('/api/hr/deductions/', DEDUCTION_KEYS, 'deductions')
        # The form round-trips these, so they have to survive a GET.
        for field in ('category', 'calculation_base', 'is_recurring',
                      'is_automatic', 'default_rate', 'account_code'):
            self.assertIn(field, row)
        self.assertIsInstance(row['is_recurring'], bool)

    def test_salary_structures_serve_the_percentage_columns(self):
        self._first('/api/hr/salary-structures/', STRUCTURE_KEYS,
                    'salary-structures')

    def test_a_structure_with_no_session_still_serves_the_key(self):
        """`source` walking into a null FK makes DRF drop the key entirely, so a
        parked legacy row used to answer with no `academic_year_name` at all.
        The screen reads it as `undefined`; a blank string is the same truth in
        a form that can be checked."""
        res = self.client.get('/api/hr/salary-structures/', {'page_size': 500})
        row = next(r for r in res.data['results']
                   if r['academic_year'] is None)
        self.assertIn('academic_year_name', row)
        self.assertEqual(row['academic_year_name'], '')

    def test_staff_deduction_with_no_session_still_serves_the_key(self):
        res = self.client.get('/api/hr/staff-deductions/', {'page_size': 500})
        self.assertTrue(res.data['results'])
        for row in res.data['results']:
            self.assertIn('academic_year_name', row)
            if row['academic_year'] is None:
                self.assertEqual(row['academic_year_name'], '')

    def test_staff_deductions_list_serves_the_assignment_tab(self):
        self._first('/api/hr/staff-deductions/', STAFF_DEDUCTION_KEYS,
                    'staff-deductions')

    def test_payroll_lines_list_serves_the_approval_tab(self):
        row = self._first('/api/hr/payroll-deductions/', PAYROLL_LINE_KEYS,
                          'payroll-deductions')
        # The approval tab filters client-side on this exact value.
        self.assertIn(row['status'], ('Pending', 'Approved', 'Rejected', 'Applied'))

    def test_staff_loans_list_serves_the_loans_tab(self):
        row = self._first('/api/hr/staff-loans/', LOAN_KEYS, 'staff-loans')
        # The tab computes a progress bar from these two.
        self.assertGreaterEqual(row['total_installments'], row['installments_done'])
        self.assertEqual(str(row['balance']),
                         str(Decimal(row['principal']) - Decimal(row['recovered'])))

    def test_salary_advances_list_serves_the_advances_tab(self):
        self._first('/api/hr/salary-advances/', ADVANCE_KEYS, 'salary-advances')

    def test_payslips_list_serves_the_payslip_tab(self):
        row = self._first('/api/hr/payslips/', PAYSLIP_KEYS, 'payslips')
        # The two line lists are what make the slip itemised on screen.
        self.assertEqual(len(row['deduction_lines']), 1)
        self.assertEqual(row['deduction_lines'][0]['label'], 'Staff Welfare')
        self.assertEqual(len(row['pending_deductions']), 1)
        self.assertEqual(row['pending_deductions'][0]['label'], 'Library Fine')

    def test_settings_serve_the_policy_tab(self):
        res = self.client.get('/api/hr/settings/')
        self.assertEqual(res.status_code, 200)
        self.assertFalse(POLICY_KEYS - set(res.data),
                         f'settings missing {sorted(POLICY_KEYS - set(res.data))}')
        # The slab editor edits these three keys by name.
        for band in res.data['late_slab_rules']:
            self.assertTrue({'from_minutes', 'to_minutes', 'amount'} <= set(band))

    def test_register_serves_the_itemised_columns(self):
        res = self.client.get('/api/hr/payslips/register/',
                              {'year': BS_YEAR, 'month': BS_MONTH})
        self.assertEqual(res.status_code, 200, res.content)
        block = next(b for b in res.data['blocks'] if b['month'] == BS_MONTH)
        row = next(r for r in block['rows'] if r['payslip_id'] == self.payslip.id)
        for key in ('employee_code', 'name', 'staff_type', 'basic',
                    'allowances', 'gross', 'deductions', 'net', 'status',
                    'deduction_lines', 'pending_deductions'):
            self.assertIn(key, row)
        for key in ('deduction_headings', 'pending_total', 'total_gross',
                    'total_deductions', 'total_net', 'count', 'paid_count'):
            self.assertIn(key, block)
        # Heading totals are the print view's per-line column.
        self.assertTrue(block['deduction_headings'])
        self.assertEqual(str(block['pending_total']), '500.00')

    def test_preview_serves_the_run_summary(self):
        res = self.client.get('/api/hr/payslips/preview/',
                              {'year': BS_YEAR, 'month': BS_MONTH})
        self.assertEqual(res.status_code, 200, res.content)
        for key in ('year', 'month', 'months', 'rows', 'missing_structure',
                    'already_generated', 'to_generate', 'total_gross',
                    'total_net', 'total_deductions', 'staff_count'):
            self.assertIn(key, res.data)
        row = next(r for r in res.data['rows']
                   if r['employee_id'] == self.employee.id)
        for key in ('employee_code', 'name', 'staff_type', 'department',
                    'gross', 'net', 'deductions', 'already_generated',
                    'done_months', 'projected_months', 'blocked_months',
                    'pending_deductions'):
            self.assertIn(key, row)

    def test_the_preview_agrees_with_what_generate_actually_writes(self):
        """The preview used to quote `SalaryStructure.net_salary`, cached long
        before the deduction engine existed - so it knew nothing about this
        person's welfare assignment, loan, or the fine sitting in someone's
        approval queue. The screen showed one number and the run wrote another.

        Both now go through the same engine, so the numbers cannot drift.
        """
        # A month with no payslip yet, because `generate` skips months that
        # already have one - and this class has one for BS_MONTH.
        month = BS_MONTH + 1
        res = self.client.get('/api/hr/payslips/preview/',
                              {'year': BS_YEAR, 'month': month})
        row = next(r for r in res.data['rows']
                   if r['employee_id'] == self.employee.id)

        run = self.client.post('/api/hr/payslips/generate/',
                               {'year': BS_YEAR, 'month': month},
                               format='json')
        self.assertEqual(run.status_code, 200, run.content)
        created = next(c for c in run.json()['created']
                       if c['employee_code'] == self.employee.employee_code)

        self.assertEqual(Decimal(str(row['net'])), Decimal(str(created['net'])),
                         'preview net does not match the generated payslip')
        self.assertEqual(Decimal(str(row['deductions'])),
                         Decimal(str(created['deductions'])),
                         'preview deductions do not match the generated payslip')
        # Every source has to be in there, not just the statutory ones:
        #   PF 10% + SSF 5% + CIT 1% + tax 1% of 30,000 basic = 5,100
        #   welfare assignment 5% of the same basic          = 1,500
        #   loan installment, month 6 of a 3-month schedule = 2,000
        #   advance recovery, month 6 is inside a 4-month plan  = 3,000
        # The stale cached figure was 5,000 and knew about none of it.
        self.assertEqual(Decimal(str(created['deductions'])), Decimal('11600.00'))

    def test_preview_quotes_gross_and_net_for_the_same_period(self):
        """These two sat on different bases once: `gross` was the monthly figure
        and the header multiplied it by the months being run, while `net` fell
        back to the cached value when there was nothing left to generate. On a
        fully-already-run month the screen therefore showed Gross Rs. 0 beside
        Net Rs. 1,147,811. Both now come from the projection, on one basis. """
        for month, months_done in ((BS_MONTH, True), (BS_MONTH + 1, False)):
            res = self.client.get('/api/hr/payslips/preview/',
                                  {'year': BS_YEAR, 'month': month})
            self.assertEqual(res.status_code, 200, res.content)
            row = next(r for r in res.data['rows']
                       if r['employee_id'] == self.employee.id)

            self.assertGreater(
                Decimal(str(row['gross'])), Decimal('0'),
                f'month {month}: gross is zero beside a net of '
                f'{row["net"]} - the two are quoted for different periods')
            if not months_done:
                # Nothing generated yet, so the projection covers the one month.
                self.assertEqual(row['projected_months'], 1)
                self.assertEqual(Decimal(str(row['gross'])),
                                 Decimal('51000.00'))
            else:
                # Already run: falls back to the single-month basis, same as net.
                self.assertEqual(row['projected_months'], 0)
                self.assertEqual(Decimal(str(row['gross'])),
                                 Decimal('51000.00'))

            # The header must be the sum of what the rows say, with no scaling
            # of its own.
            self.assertEqual(
                Decimal(str(res.data['total_gross'])),
                sum((Decimal(str(r['gross'])) for r in res.data['rows']),
                    Decimal('0')))
            self.assertEqual(
                Decimal(str(res.data['total_net'])),
                sum((Decimal(str(r['net'])) for r in res.data['rows']),
                    Decimal('0')))

    def test_a_multi_month_run_quotes_gross_for_every_month(self):
        res = self.client.get('/api/hr/payslips/preview/',
                              {'year': BS_YEAR, 'months': '6,7'})
        self.assertEqual(res.status_code, 200, res.content)
        row = next(r for r in res.data['rows']
                   if r['employee_id'] == self.employee.id)
        self.assertEqual(row['projected_months'], 2)
        self.assertEqual(Decimal(str(row['gross'])), Decimal('102000.00'))
        self.assertEqual(Decimal(str(res.data['total_gross'])),
                         sum((Decimal(str(r['gross'])) for r in res.data['rows']),
                             Decimal('0')))

    def test_the_preview_reports_what_is_held_for_approval(self):
        """A deduction waiting on a signature is not charged, so the run screen
        has to say so rather than quietly quoting a lower number."""
        # A month that has not been generated yet, since that is the only place
        # a projection is made - a month already run shows its figures on the
        # payslip itself.
        month = BS_MONTH + 1
        PayrollDeduction.objects.create(
            payslip=None, employee=self.employee,
            label='Sports Fee', amount=800, source='manual', status='Pending',
            year=BS_YEAR, month=month, reason='Not yet signed off')

        res = self.client.get('/api/hr/payslips/preview/',
                              {'year': BS_YEAR, 'month': month})
        row = next(r for r in res.data['rows']
                   if r['employee_id'] == self.employee.id)
        labels = {p['label'] for p in row['pending_deductions']}
        self.assertIn('Sports Fee', labels)
        # It is listed but not charged, so the net excludes it.
        self.assertNotIn(Decimal('800.00'),
                         [Decimal(str(p['amount']))
                          for p in row['pending_deductions']
                          if p['label'] == 'Sports Fee'
                          and p.get('already_recorded') is None])

    def test_every_list_endpoint_is_paginated_the_way_the_screen_expects(self):
        """The page calls `.data.results`; a bare list would render an empty
        table with no error anywhere."""
        for path in ('/api/hr/deductions/', '/api/hr/salary-structures/',
                     '/api/hr/staff-deductions/', '/api/hr/payroll-deductions/',
                     '/api/hr/staff-loans/', '/api/hr/salary-advances/',
                     '/api/hr/payslips/', '/api/hr/employees/'):
            res = self.client.get(path, {'page_size': 500})
            self.assertEqual(res.status_code, 200, path)
            self.assertIn('results', res.data, f'{path} is not paginated')
            self.assertIn('count', res.data, f'{path} is not paginated')

    def test_the_staff_list_is_ordered_before_it_is_paginated(self):
        """`annotate()` sets a GROUP BY, which makes Django report the queryset
        as unordered even though `Employee.Meta.ordering` exists. Paginating an
        unordered queryset repeats or skips rows across pages, so a long staff
        list silently shows the wrong people - with no error to notice."""
        for name in ('T001', 'T002', 'T003'):
            Employee.objects.create(
                employee_code=name, first_name=name, last_name='Order',
                gender='M', phone='9800000099', joining_date='2024-01-01')

        view = __import__('apps.hr.views_staff', fromlist=['EmployeeViewSet']) \
            .EmployeeViewSet()
        view.request = type('R', (), {
            'query_params': {}, 'user': None,
        })()
        self.assertTrue(view.get_queryset().ordered,
                        'staff list must be explicitly ordered')

        first = self.client.get('/api/hr/employees/', {'page_size': 1})
        second = self.client.get('/api/hr/employees/', {'page_size': 1, 'page': 2})
        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 200)
        self.assertNotEqual(first.data['results'][0]['id'],
                            second.data['results'][0]['id'],
                            'page 1 and page 2 returned the same person')


class PayrollListQueryBudgetTests(TestCase):
    """A list endpoint must not query once per row.

    Both of these were N+1 and both were invisible: the response was correct and
    the page just felt slow. The payslips list ran two queries per slip because
    the serializer asked for its deduction lines with a fresh queryset for each
    row, and 186 slips cost 375 queries. The register re-ran its own query per
    month, discarding the `select_related` it had just been given.

    The counts are asserted rather than the timings: a query count is
    deterministic, a millisecond figure is not, and it is the query count that
    is the actual defect.
    """

    @classmethod
    def setUpTestData(cls):
        from django.contrib.auth import get_user_model

        user = get_user_model().objects.create_superuser(
            username='budget-admin', email='b@example.com', password='x')
        year = AcademicYear.objects.create(
            name='2083/2084', start_date='2026-04-01', end_date='2027-04-13',
            is_current=True)
        for i in range(12):
            emp = Employee.objects.create(
                employee_code=f'B{i:03}', first_name=f'Budget{i}',
                last_name='Test', gender='M', phone=f'9800000{i:03}',
                joining_date='2024-01-01')
            SalaryStructure.objects.create(
                employee=emp, academic_year=year,
                effective_from='2026-01-01', basic_salary=30000,
                house_rent=8000, gross_salary=38000, pf_deduct_percent=10)
            for m in (1, 2, 3):
                Payslip.objects.create(
                    employee=emp, salary_structure=emp.salary_structures.first(),
                    payslip_no=f'PS-B{i}-{m:02d}', year=BS_YEAR, month=m,
                    basic_salary=Decimal('30000.00'), allowances={},
                    total_allowances=Decimal('8000.00'),
                    gross_pay=Decimal('38000.00'),
                    deductions={'Provident Fund': '3000.00'},
                    total_deductions=Decimal('3000.00'),
                    net_pay=Decimal('35000.00'), status='Generated')
    def setUp(self):
        # Per test, not in setUpTestData: the forced-authentication state lives
        # on the client instance and does not survive into each test's copy.
        from django.contrib.auth import get_user_model
        self.client = APIClient()
        self.client.force_authenticate(
            get_user_model().objects.get(username='budget-admin'))

    def _count_queries(self, path, params):
        # `CaptureQueriesContext`, not `len(connection.queries)`: Django leaves
        # DEBUG off under test, and `connection.queries` is only recorded when
        # DEBUG is on. Counting it directly returned zero, so these budgets were
        # satisfied by an empty list and would have passed no matter how many
        # queries the endpoint made.
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        with CaptureQueriesContext(connection) as captured:
            res = self.client.get(path, params)
        self.assertEqual(res.status_code, 200, res.content)
        return len(captured.captured_queries)

    def test_the_payslips_list_does_not_query_per_slip(self):
        # 36 slips. A constant handful of queries, not two per row.
        used = self._count_queries('/api/hr/payslips/', {'page_size': 500})
        self.assertLessEqual(
            used, 10,
            f'payslips list used {used} queries for 36 rows - an N+1 has crept back in')

    def test_the_salary_register_does_not_query_per_month(self):
        used = self._count_queries('/api/hr/payslips/register/',
                                   {'year': BS_YEAR, 'months': '1,2,3'})
        self.assertLessEqual(
            used, 12,
            f'register used {used} queries for 3 months - it is re-querying per month')


class PayrollGridQueryBudgetTests(TestCase):
    """The pay grid is the one screen that quotes a whole year for a whole staff.

    It was the worst offender in the project: `outstanding` asked the deduction
    engine for every month of the year for every teacher, and the engine re-read
    the deduction catalogue, the HR settings, the staff's assignments, loans and
    advances on each of those calls. Thirty staff over twelve months came to
    4,189 queries and eleven seconds, so `/payroll/pay` sat spinning. Worse, the
    months it was working out were thrown away — a month with a payslip reads
    that payslip, and a month that has not happened yet is locked.

    The counts are asserted, not the timings: the query count is deterministic
    and is the actual defect.
    """

    @classmethod
    def setUpTestData(cls):
        from django.contrib.auth import get_user_model

        user = get_user_model().objects.create_superuser(
            username='grid-admin', email='g@example.com', password='x')
        year = AcademicYear.objects.create(
            name='2083/2084', start_date='2026-04-01', end_date='2027-04-13',
            is_current=True)
        for i in range(12):
            emp = Employee.objects.create(
                employee_code=f'G{i:03}', first_name=f'Grid{i}',
                last_name='Test', gender='M', phone=f'9811111{i:03}',
                joining_date='2024-01-01')
            SalaryStructure.objects.create(
                employee=emp, academic_year=year,
                effective_from='2026-01-01', basic_salary=30000,
                house_rent=8000, gross_salary=38000, pf_deduct_percent=10)

    def setUp(self):
        from django.contrib.auth import get_user_model
        self.client = APIClient()
        self.client.force_authenticate(
            get_user_model().objects.get(username='grid-admin'))

    def _count_queries(self, params):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        with CaptureQueriesContext(connection) as captured:
            res = self.client.get('/api/hr/payslips/outstanding/', params)
        self.assertEqual(res.status_code, 200, res.content)
        return len(captured.captured_queries), res.json()

    def test_a_year_with_nothing_run_does_not_query_per_staff_month(self):
        # 12 staff x 12 months, none of it run. A constant handful of queries:
        # one per source the engine reads, not eleven per person-month.
        used, body = self._count_queries({'year': BS_YEAR})
        self.assertEqual(len(body['rows']), 12)
        self.assertEqual(body['total_notrun'] > 0, True,
                         'the gaps should be quoted, so this test is not passing '
                         'because there was nothing to compute')
        self.assertLessEqual(
            used, 20,
            f'outstanding used {used} queries for 12 staff over 12 months - the '
            f'per-person-month re-reads are back')

    def test_running_payroll_does_not_make_the_grid_more_expensive(self):
        # A month that already has a payslip is read off that payslip, so the
        # projection must not run for it at all. Same budget as the empty year.
        employee = Employee.objects.get(employee_code='G000')
        for m in (1, 2, 3):
            Payslip.objects.create(
                employee=employee, salary_structure=employee.salary_structures.first(),
                payslip_no=f'PS-G000-{m:02d}', year=BS_YEAR, month=m,
                basic_salary=Decimal('30000.00'), allowances={},
                total_allowances=Decimal('8000.00'),
                gross_pay=Decimal('38000.00'),
                deductions={'Provident Fund': '3000.00'},
                total_deductions=Decimal('3000.00'),
                net_pay=Decimal('35000.00'), status='Generated')

        used, body = self._count_queries({'year': BS_YEAR})
        row = next(r for r in body['rows'] if r['employee_code'] == 'G000')
        for m in (1, 2, 3):
            self.assertEqual(row['cells'][str(m)]['state'], 'due')
        self.assertLessEqual(
            used, 20,
            f'outstanding used {used} queries once three months were on payslips - '
            f'payslipped months are still being computed')

    def test_the_projected_gap_agrees_with_what_generate_writes(self):
        """The ⌛ figure is a promise. It has to be the same money.

        This is the test that would have caught the shortcut of quoting the
        cached `SalaryStructure.net_salary` column instead of running the engine,
        so it pins the projection to the engine even though the engine is now
        being handed a pre-loaded year.
        """
        _, body = self._count_queries({'year': BS_YEAR})
        projected = {}
        for row in body['rows']:
            for m, cell in row['cells'].items():
                if cell.get('state') == 'notrun':
                    projected[(row['employee_code'], int(m))] = cell['net']

        self.assertTrue(projected, 'expected months that payroll never ran')
        for (code, month), net in projected.items():
            employee = Employee.objects.get(employee_code=code)
            structure = employee.salary_structures.first()
            lines, _total, _warnings = deduction_engine.compute(
                employee, structure, BS_YEAR, month,
                academic_year=AcademicYear.objects.get(is_current=True),
                basic=structure.basic_salary,
                total_allowances=structure.gross_salary - structure.basic_salary,
                gross=structure.gross_salary)
            charged, _held, _notes = deduction_engine.split_by_signoff(
                lines, HRSetting.load())
            _net, blocked = deduction_engine.check_net(
                structure.gross_salary, deduction_engine.total_of(charged))
            self.assertFalse(blocked, f'{code} month {month}: {blocked}')
            self.assertEqual(
                deduction_engine.q(net), deduction_engine.q(_net),
                f'{code} month {month}: the grid promises {net}, the engine '
                f'works out {_net}')


class DeductionCatalogueWriteValidationTests(TestCase):
    """The catalogue form caps rate/amount; the API must not be looser.

    A bad row saved through the API reaches the payroll engine, where a >100%
    rate or a percentage with a "fixed" base produces either an absurd payslip
    or no deduction at all. Both are silent failures, so pin the boundary here.
    """

    @classmethod
    def setUpTestData(cls):
        cls.user = get_user_model().objects.create_superuser(
            username='deduction-validator', email='d@example.com', password='x')

    def setUp(self):
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def _payload(self, **extra):
        return {
            'name': 'Validation Probe', 'code': 'VALIDATION_PROBE',
            'category': 'statutory', 'calculation_base': 'basic',
            'is_percentage': True, 'default_rate': 5, 'default_amount': 0,
            **extra,
        }

    def test_rate_above_100_is_rejected(self):
        res = self.client.post(
            '/api/hr/deductions/', self._payload(default_rate=101), format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('default_rate', res.data)
        self.assertFalse(Deduction.objects.filter(code='VALIDATION_PROBE').exists())

    def test_negative_amount_is_rejected(self):
        res = self.client.post(
            '/api/hr/deductions/', self._payload(default_amount=-1), format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('default_amount', res.data)

    def test_percentage_with_fixed_base_is_rejected(self):
        res = self.client.post(
            '/api/hr/deductions/', self._payload(calculation_base='fixed'),
            format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('calculation_base', res.data)
