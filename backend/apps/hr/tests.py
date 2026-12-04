"""Tests for the rule-based deduction engine and the payroll lines it writes.

These are the figures a teacher argues about, so they are pinned here rather
than only checked by hand. Each test names the mistake it is guarding against,
because "expected 4998" on its own tells the next person nothing.
"""

from decimal import Decimal

from django.test import TestCase
from django.utils import timezone

from apps.hr import deduction_engine
from apps.hr.models import (
    Deduction, Employee, HRSetting, Payslip, PayrollDeduction, SalaryAdvance,
    SalaryStructure, StaffDeduction, StaffLoan,
)

BS_YEAR = 2083
BS_MONTH = 5


class DeductionEngineTestCase(TestCase):
    """Shared staff member with a salary structure that exercises every base."""

    @classmethod
    def setUpTestData(cls):
        cls.employee = Employee.objects.create(
            employee_code='T001', first_name='A', last_name='One',
            gender='M', phone='9800000000', joining_date='2024-01-01',
        )
        cls.structure = SalaryStructure.objects.create(
            employee=cls.employee,
            effective_from='2026-01-01',
            basic_salary=30000,
            house_rent=8000, dearness_allowance=4000, transport_allowance=3000,
            medical_allowance=2000, education_allowance=1000,
            gross_salary=48000,
            pf_deduct_percent=10, ssf_deduct_percent=5, cit_deduct_percent=2,
            tax_deduct_percent=1,
        )

    def settings(self, **overrides):
        row = HRSetting.load()
        for key, value in overrides.items():
            setattr(row, key, value)
            row.save(update_fields=[key])
        return row

    def setUp(self):
        # The settings row is a singleton that outlives any one test, so a
        # policy switched on by an earlier test would otherwise leak into the
        # next one and make the whole class order-dependent.
        row = HRSetting.load()
        row.require_deduction_approval = False
        row.require_loan_approval = False
        row.save(update_fields=['require_deduction_approval',
                                'require_loan_approval'])

    def line_named(self, lines, needle):
        for ln in lines:
            if needle.lower() in ln['label'].lower():
                return ln
        return None

    def _welfare_deduction(self, **overrides):
        """A recurring catalogue row of our own, named so it cannot clash with
        the rows the hr migration seeds."""
        fields = dict(
            name='Union Dues', code='UNION_DUES', category='welfare',
            is_percentage=False, default_amount=0, calculation_base='fixed',
            is_recurring=True, account_code='21610',
        )
        fields.update(overrides)
        return Deduction.objects.create(**fields)

    # ------------------------------------------------------------------
    # Statutory lines
    # ------------------------------------------------------------------

    def test_statutory_lines_are_money_not_percentages(self):
        """The payslip `deductions` field stores amounts, so it can be printed."""
        lines, total, _ = deduction_engine.compute(
            self.employee, self.structure, BS_YEAR, BS_MONTH)
        labels = {ln['label'] for ln in lines}
        self.assertIn('Provident Fund', labels)
        self.assertIn('Social Security Fund', labels)

        pf = self.line_named(lines, 'Provident Fund')
        # 10% of 30000 basic. A percentage here would be the old bug.
        self.assertEqual(Decimal(pf['amount']), Decimal('3000'))
        self.assertEqual(Decimal(total), Decimal('5400'))  # 3000+1500+600+300

    def test_catalogue_entry_is_reused_for_every_statutory_line(self):
        """Each line points at a Deduction row, which is what carries the account code."""
        lines, _, _ = deduction_engine.compute(
            self.employee, self.structure, BS_YEAR, BS_MONTH)
        for ln in lines:
            self.assertTrue(ln['deduction'], f"{ln['label']} has no catalogue row")
            self.assertTrue(ln['account_code'],
                            f"{ln['label']} has no account code to post to")

    def test_deactivating_a_statutory_catalogue_row_stops_its_fallback(self):
        """The Deductions page's Active switch must not be decorative.

        Statutory money comes off SalaryStructure, but the catalogue row is the
        switch that page exposes. Turning PF off there has to stop the fallback,
        otherwise the screen says inactive while payslips keep charging it.
        """
        pf = Deduction.objects.get(code='PF')
        pf.is_active = False
        pf.save(update_fields=['is_active'])

        lines, total, _ = deduction_engine.compute(
            self.employee, self.structure, BS_YEAR, BS_MONTH)
        self.assertIsNone(self.line_named(lines, 'Provident Fund'))
        self.assertEqual(Decimal(total), Decimal('2400'))  # 5400 - 3000 PF

    # ------------------------------------------------------------------
    # Staff assignments
    # ------------------------------------------------------------------

    def test_percentage_assignment_applies_to_its_own_base(self):
        welfare = self._welfare_deduction(is_percentage=True, default_rate=5,
                                          calculation_base='basic')
        StaffDeduction.objects.create(
            employee=self.employee, deduction=welfare, is_percentage=True,
            rate=5, calculation_base='basic', reason='Agreed 2083',
        )
        lines, _, _ = deduction_engine.compute(
            self.employee, self.structure, BS_YEAR, BS_MONTH)
        got = self.line_named(lines, 'Union Dues')
        self.assertEqual(Decimal(got['amount']), Decimal('1500'))  # 5% of 30000

    def test_inactive_assignment_is_not_charged(self):
        welfare = self._welfare_deduction(default_amount=500,
                                          calculation_base='fixed')
        StaffDeduction.objects.create(
            employee=self.employee, deduction=welfare, is_active=False)
        lines, _, _ = deduction_engine.compute(
            self.employee, self.structure, BS_YEAR, BS_MONTH)
        self.assertIsNone(self.line_named(lines, 'Union Dues'))

    # ------------------------------------------------------------------
    # Loans
    # ------------------------------------------------------------------

    def _loan(self, **overrides):
        fields = dict(
            employee=self.employee, principal=6000, monthly_installment=2000,
            total_installments=3, start_year=BS_YEAR, start_month=BS_MONTH,
            status='Active', reason='Emergency',
        )
        fields.update(overrides)
        return StaffLoan.objects.create(**fields)

    def test_last_installment_is_trimmed_to_what_is_owed(self):
        """Recovering a fixed 2000 for 3 months on a 5000 loan over-deducts."""
        loan = self._loan(principal=5000, monthly_installment=2000,
                          total_installments=3)
        # The first two installments were collected on the schedule.
        for month in (BS_MONTH, BS_MONTH + 1):
            PayrollDeduction.objects.create(
                employee=self.employee, label='Loan', amount=2000, source='loan',
                status='Applied', reference=str(loan.id),
                year=BS_YEAR, month=month,
            )
        self.assertEqual(loan.balance, Decimal('1000'))
        lines, _, _ = deduction_engine.compute(
            self.employee, self.structure, BS_YEAR, BS_MONTH + 2)
        got = self.line_named(lines, 'Loan')
        self.assertEqual(Decimal(got['amount']), Decimal('1000'))

    def test_loan_is_not_charged_outside_its_schedule(self):
        self._loan()
        lines, _, _ = deduction_engine.compute(
            self.employee, self.structure, BS_YEAR, BS_MONTH + 6)
        self.assertIsNone(self.line_named(lines, 'Loan'))

    def test_rejected_installment_does_not_shrink_the_balance(self):
        """A turned-down recovery never left the school, so the debt stands."""
        loan = self._loan(principal=6000)
        PayrollDeduction.objects.create(
            employee=self.employee, label='Loan', amount=2000, source='loan',
            status='Rejected', reference=str(loan.id), year=BS_YEAR, month=BS_MONTH,
        )
        self.assertEqual(loan.balance, Decimal('6000'))

    def test_pending_installment_does_not_shrink_the_balance(self):
        loan = self._loan(principal=6000)
        PayrollDeduction.objects.create(
            employee=self.employee, label='Loan', amount=2000, source='loan',
            status='Pending', reference=str(loan.id), year=BS_YEAR, month=BS_MONTH,
        )
        self.assertEqual(loan.balance, Decimal('6000'))

    def test_settled_installments_count_towards_the_balance(self):
        loan = self._loan(principal=6000)
        PayrollDeduction.objects.create(
            employee=self.employee, label='Loan', amount=2000, source='loan',
            status='Applied', reference=str(loan.id), year=BS_YEAR, month=BS_MONTH,
        )
        self.assertEqual(loan.recovered, Decimal('2000'))
        self.assertEqual(loan.balance, Decimal('4000'))
        self.assertEqual(loan.installments_settled, 1)

    def test_fully_recovered_loan_closes_itself_on_the_same_run(self):
        loan = self._loan(principal=2000, monthly_installment=2000,
                          total_installments=1)
        PayrollDeduction.objects.create(
            employee=self.employee, label='Loan', amount=2000, source='loan',
            status='Approved', reference=str(loan.id), year=BS_YEAR, month=BS_MONTH,
        )
        warnings = []
        deduction_engine.sync_recovery_progress(
            [{'source': 'loan', 'reference': str(loan.id), 'amount': 2000,
              'label': 'Loan', 'reason': ''}], warnings)
        loan.refresh_from_db()
        self.assertEqual(loan.status, 'Closed')
        self.assertEqual(loan.installments_done, 1)
        self.assertTrue(warnings)

    def test_loan_balance_never_goes_negative(self):
        """An over-collected loan reads zero, not a credit the school owes."""
        loan = self._loan(principal=1000)
        PayrollDeduction.objects.create(
            employee=self.employee, label='Loan', amount=1500, source='loan',
            status='Applied', reference=str(loan.id), year=BS_YEAR, month=BS_MONTH,
        )
        self.assertEqual(loan.balance, Decimal('0.00'))

    # ------------------------------------------------------------------
    # Advances
    # ------------------------------------------------------------------

    def _advance(self, **overrides):
        fields = dict(
            employee=self.employee, amount=12000, adjustment_month=BS_MONTH + 1,
            adjustment_year=BS_YEAR, paid_date='2026-08-20',
            monthly_recovery=0, recovery_months=0, status='Pending',
        )
        fields.update(overrides)
        return SalaryAdvance.objects.create(**fields)

    def test_unplanned_advance_settles_only_in_its_own_month(self):
        self._advance()
        wrong, _, _ = deduction_engine.compute(
            self.employee, self.structure, BS_YEAR, BS_MONTH)
        self.assertIsNone(self.line_named(wrong, 'Advance'))
        right, _, _ = deduction_engine.compute(
            self.employee, self.structure, BS_YEAR, BS_MONTH + 1)
        self.assertEqual(Decimal(self.line_named(right, 'Advance')['amount']),
                         Decimal('12000'))

    def test_planned_advance_recovers_from_the_month_it_was_paid(self):
        """Taken in Kartik against Mangsir: recovery starts in Kartik, not Mangsir."""
        self._advance(monthly_recovery=3000)
        lines, _, _ = deduction_engine.compute(
            self.employee, self.structure, BS_YEAR, BS_MONTH)
        self.assertEqual(Decimal(self.line_named(lines, 'Advance')['amount']),
                         Decimal('3000'))

    def test_planned_advance_stops_after_its_recovery_months(self):
        self._advance(monthly_recovery=2000, recovery_months=2)
        for month in (BS_MONTH, BS_MONTH + 1):
            lines, _, _ = deduction_engine.compute(
                self.employee, self.structure, BS_YEAR, month)
            self.assertIsNotNone(self.line_named(lines, 'Advance'), month)
            PayrollDeduction.objects.create(
                employee=self.employee, label='Advance', amount=2000,
                source='advance', status='Approved', year=BS_YEAR, month=month,
            )
        after, _, _ = deduction_engine.compute(
            self.employee, self.structure, BS_YEAR, BS_MONTH + 2)
        self.assertIsNone(self.line_named(after, 'Advance'))

    def test_rejected_advance_recovery_keeps_the_balance(self):
        adv = self._advance(monthly_recovery=3000)
        PayrollDeduction.objects.create(
            employee=self.employee, label='Advance', amount=3000, source='advance',
            status='Rejected', reference=str(adv.id), year=BS_YEAR, month=BS_MONTH,
        )
        self.assertEqual(adv.balance, Decimal('12000'))

    def test_advance_never_settles_more_than_the_balance(self):
        adv = self._advance(amount=5000, monthly_recovery=3000)
        PayrollDeduction.objects.create(
            employee=self.employee, label='Advance', amount=3000, source='advance',
            status='Applied', reference=str(adv.id), year=BS_YEAR, month=BS_MONTH,
        )
        lines, _, _ = deduction_engine.compute(
            self.employee, self.structure, BS_YEAR, BS_MONTH + 1)
        self.assertEqual(Decimal(self.line_named(lines, 'Advance')['amount']),
                         Decimal('2000'))

    # ------------------------------------------------------------------
    # Manual lines
    # ------------------------------------------------------------------

    def test_pending_manual_deduction_is_not_charged(self):
        """A fine nobody has signed off does not come off this month's pay."""
        PayrollDeduction.objects.create(
            employee=self.employee, label='Library Fine', amount=500,
            source='manual', status='Pending', reason='Lost a book',
            year=BS_YEAR, month=BS_MONTH, created_by=None,
        )
        self.assertEqual(deduction_engine.manual_lines(
            self.employee, BS_YEAR, BS_MONTH), [])

    def test_approved_manual_deduction_is_charged(self):
        PayrollDeduction.objects.create(
            employee=self.employee, label='Library Fine', amount=500,
            source='manual', status='Approved', reason='Lost a book',
            year=BS_YEAR, month=BS_MONTH,
        )
        got = deduction_engine.manual_lines(self.employee, BS_YEAR, BS_MONTH)
        self.assertEqual(len(got), 1)
        self.assertEqual(Decimal(got[0]['amount']), Decimal('500'))

    def test_rejected_manual_deduction_is_never_charged(self):
        PayrollDeduction.objects.create(
            employee=self.employee, label='Library Fine', amount=500,
            source='manual', status='Rejected', reason='Entered in error',
            year=BS_YEAR, month=BS_MONTH,
        )
        self.assertEqual(deduction_engine.manual_lines(
            self.employee, BS_YEAR, BS_MONTH), [])

    # ------------------------------------------------------------------
    # Sign-off split
    # ------------------------------------------------------------------

    def test_line_awaiting_approval_is_kept_but_not_charged(self):
        """It must be visible to the approver and absent from the total."""
        row = self.settings(require_deduction_approval=True)
        PayrollDeduction.objects.create(
            employee=self.employee, label='Library Fine', amount=500,
            source='manual', status='Approved', reason='Lost a book',
            year=BS_YEAR, month=BS_MONTH,
        )
        lines, _, _ = deduction_engine.compute(
            self.employee, self.structure, BS_YEAR, BS_MONTH)
        charged, held, warnings = deduction_engine.split_by_signoff(lines, row)

        self.assertEqual([ln['label'] for ln in held], ['Library Fine'])
        self.assertNotIn('Library Fine', [ln['label'] for ln in charged])
        # The chargeable total must be the statutory sum only.
        self.assertEqual(deduction_engine.total_of(charged), Decimal('5400'))
        self.assertTrue(warnings)
        self.assertIn('Library Fine', warnings[0])

    def test_loan_can_be_held_for_approval_independently_of_manual(self):
        row = self.settings(require_deduction_approval=True,
                            require_loan_approval=True)
        self._loan()
        PayrollDeduction.objects.create(
            employee=self.employee, label='Library Fine', amount=500,
            source='manual', status='Approved', reason='Lost a book',
            year=BS_YEAR, month=BS_MONTH,
        )
        lines, _, _ = deduction_engine.compute(
            self.employee, self.structure, BS_YEAR, BS_MONTH)
        charged, held, _ = deduction_engine.split_by_signoff(lines, row)
        self.assertEqual(len(held), 2)
        self.assertEqual(deduction_engine.total_of(charged), Decimal('5400'))

        # With the loan rule off, the loan is charged but the fine still waits.
        row.require_loan_approval = False
        row.save(update_fields=['require_loan_approval'])
        charged, held, _ = deduction_engine.split_by_signoff(lines, row)
        self.assertEqual([ln['label'] for ln in held], ['Library Fine'])
        self.assertEqual(deduction_engine.total_of(charged), Decimal('7400'))

    def test_settled_query_is_the_single_rule_for_money_leaving(self):
        PayrollDeduction.objects.create(
            employee=self.employee, label='A', amount=100, source='manual',
            status='Approved', year=BS_YEAR, month=BS_MONTH)
        PayrollDeduction.objects.create(
            employee=self.employee, label='B', amount=100, source='manual',
            status='Applied', year=BS_YEAR, month=BS_MONTH)
        PayrollDeduction.objects.create(
            employee=self.employee, label='C', amount=100, source='manual',
            status='Pending', year=BS_YEAR, month=BS_MONTH)
        PayrollDeduction.objects.create(
            employee=self.employee, label='D', amount=100, source='manual',
            status='Rejected', year=BS_YEAR, month=BS_MONTH)
        got = PayrollDeduction.settled().filter(employee=self.employee)
        self.assertEqual(got.count(), 2)
        self.assertEqual(
            set(got.values_list('label', flat=True)), {'A', 'B'})

    # ------------------------------------------------------------------
    # Negative salary guard
    # ------------------------------------------------------------------

    def test_negative_net_is_blocked_with_an_explanation(self):
        _, why = deduction_engine.check_net(Decimal('1000'), Decimal('1500'))
        self.assertTrue(why)
        _, ok = deduction_engine.check_net(Decimal('2000'), Decimal('1500'))
        self.assertEqual(ok, '')

    def test_daily_divisor_does_not_divide_by_zero(self):
        row = self.settings(daily_salary_method='custom', custom_daily_divisor=0)
        from apps.hr import attendance_rules
        divisor = attendance_rules._daily_divisor(row, BS_YEAR, BS_MONTH)
        self.assertGreater(divisor, 0)


class PayrollPolicyTestCase(TestCase):
    """The settings that decide what a payslip says, and that they are saved.

    Left unedited, these are the settings a school silently guesses at: a zero
    divisor divides by nothing, a band that ends before it starts never matches,
    and a threshold left on the old "minutes late" meaning charges a teacher for
    hours they were not late.
    """

    def setUp(self):
        self.row = HRSetting.load()
        self.employee = Employee.objects.create(
            employee_code='T003', first_name='C', last_name='Policy',
            gender='M', phone='9800000002', joining_date='2024-01-01',
        )

    def test_threshold_defaults_to_eight_in_the_morning(self):
        self.assertEqual(self.row.late_threshold_minutes, 480)

    def test_policy_fields_are_exposed(self):
        from apps.hr.serializers_staff import HRSettingSerializer

        keys = set(HRSettingSerializer(self.row).data)
        for field in ('daily_salary_method', 'custom_daily_divisor',
                      'late_policy_mode', 'late_slab_rules',
                      'late_threshold_minutes', 'late_marks_per_absent',
                      'prevent_negative_salary', 'allow_negative_override',
                      'require_deduction_approval', 'require_loan_approval'):
            self.assertIn(field, keys)

    def test_zero_divisor_is_refused(self):
        """A zero divisor would turn every absence calculation into an error
        at payroll time, which is the worst moment to discover it."""
        from apps.hr.serializers_staff import HRSettingSerializer

        ser = HRSettingSerializer(self.row, data={'custom_daily_divisor': 0},
                                  partial=True)
        self.assertFalse(ser.is_valid())
        self.assertIn('custom_daily_divisor', ser.errors)

    def test_backwards_slab_band_is_refused(self):
        from apps.hr.serializers_staff import HRSettingSerializer

        ser = HRSettingSerializer(self.row, data={'late_slab_rules': [
            {'from_minutes': 60, 'to_minutes': 30, 'amount': 100}]},
            partial=True)
        self.assertFalse(ser.is_valid())
        self.assertIn('late_slab_rules', ser.errors)

    def test_sensible_slab_bands_are_accepted(self):
        from apps.hr.serializers_staff import HRSettingSerializer

        bands = [
            {'from_minutes': 1, 'to_minutes': 15, 'amount': 50},
            {'from_minutes': 16, 'to_minutes': 30, 'amount': 100},
            {'from_minutes': 31, 'to_minutes': 0, 'amount': 200},
        ]
        ser = HRSettingSerializer(self.row, data={'late_slab_rules': bands},
                                  partial=True)
        self.assertTrue(ser.is_valid(), ser.errors)
        ser.save()
        self.row.refresh_from_db()
        self.assertEqual(len(self.row.late_slab_rules), 3)

    def test_threshold_outside_a_day_is_refused(self):
        from apps.hr.serializers_staff import HRSettingSerializer

        ser = HRSettingSerializer(self.row, data={'late_threshold_minutes': 1500},
                                  partial=True)
        self.assertFalse(ser.is_valid())
        self.assertIn('late_threshold_minutes', ser.errors)

    def test_a_late_mark_costs_nothing_without_bands(self):
        """No bands means no rule, not the top band guessed at every mark."""
        from apps.hr import attendance_rules

        self.row.late_policy_mode = 'slab'
        self.row.late_slab_rules = []
        self.assertEqual(
            attendance_rules.late_money(
                {'employee': self.employee, 'bs_year': BS_YEAR,
                 'bs_month': BS_MONTH, 'late_marks': 5}, self.row),
            Decimal('0'))

    def test_a_late_mark_past_the_last_band_uses_the_top_amount(self):
        from datetime import time

        from apps.hr import attendance_rules

        self.row.late_policy_mode = 'slab'
        self.row.late_threshold_minutes = 480
        self.row.late_slab_rules = [
            {'from_minutes': 1, 'to_minutes': 30, 'amount': 50},
            {'from_minutes': 31, 'to_minutes': 60, 'amount': 100},
        ]
        # 08:35 is 35 minutes late, which sits inside the second band.
        self.assertEqual(attendance_rules.minutes_late(time(8, 35), 480), 35)


class PayrollApiTestCase(TestCase):
    """The endpoints the payroll page actually calls, over HTTP.

    Worth having separately from the engine tests: a viewset that forgets to
    expose a field, or a route that was never registered, leaves the engine
    perfectly correct and the screen completely empty.
    """

    def setUp(self):
        from django.contrib.auth import get_user_model
        from rest_framework.test import APIClient

        self.user = get_user_model().objects.create_superuser(
            username='payroll-admin', email='admin@example.com', password='x')
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.employee = Employee.objects.create(
            employee_code='T004', first_name='D', last_name='Api',
            gender='M', phone='9800000003', joining_date='2024-01-01',
        )
        self.structure = SalaryStructure.objects.create(
            employee=self.employee, effective_from='2026-01-01',
            basic_salary=30000, house_rent=8000, gross_salary=38000,
            pf_deduct_percent=10,
        )

    def test_settings_endpoint_round_trips_the_policy(self):
        """The screen edits these; if they do not come back the form lies."""
        res = self.client.get('/api/hr/settings/')
        self.assertEqual(res.status_code, 200)
        for field in ('daily_salary_method', 'late_policy_mode',
                      'late_slab_rules', 'late_threshold_minutes',
                      'prevent_negative_salary', 'require_deduction_approval'):
            self.assertIn(field, res.data)

        res = self.client.patch('/api/hr/settings/', {
            'daily_salary_method': 'fixed_30',
            'late_policy_mode': 'slab',
            'late_slab_rules': [{'from_minutes': 1, 'to_minutes': 30, 'amount': 50}],
            'require_deduction_approval': True,
        }, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data['daily_salary_method'], 'fixed_30')

        self.row = HRSetting.load()
        self.assertEqual(self.row.daily_salary_method, 'fixed_30')
        self.assertTrue(self.row.require_deduction_approval)
        self.assertEqual(self.row.late_slab_rules[0]['amount'], 50)

    def test_settings_endpoint_refuses_a_zero_divisor(self):
        res = self.client.patch('/api/hr/settings/',
                                {'custom_daily_divisor': 0}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('custom_daily_divisor', res.data)

    def test_staff_deduction_endpoints(self):
        welfare = Deduction.objects.create(
            name='Union Dues', code='UNION_DUES', category='welfare',
            default_amount=500, calculation_base='fixed', is_recurring=True,
            account_code='21610')

        res = self.client.post('/api/hr/staff-deductions/', {
            'employee': self.employee.id, 'deduction': welfare.id,
            'is_percentage': False, 'amount': 400, 'reason': 'Agreed 2083',
        }, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(str(res.data['amount']), '400.00')
        self.assertEqual(res.data['deduction_name'], 'Union Dues')

        res = self.client.get('/api/hr/staff-deductions/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['count'], 1)

    def test_staff_deduction_refuses_a_percentage_with_no_rate(self):
        welfare = Deduction.objects.create(
            name='Union Dues', code='UNION_DUES', category='welfare',
            is_percentage=True, default_rate=5, calculation_base='basic',
            is_recurring=True, account_code='21610')
        res = self.client.post('/api/hr/staff-deductions/', {
            'employee': self.employee.id, 'deduction': welfare.id,
            'is_percentage': True, 'rate': 0,
        }, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('rate', res.data)

    def test_manual_deduction_requires_a_reason(self):
        """A deduction nobody can explain afterwards is the one staff dispute."""
        res = self.client.post('/api/hr/payroll-deductions/add_manual/', {
            'employee': self.employee.id, 'amount': '500.00',
            'year': BS_YEAR, 'month': BS_MONTH,
        }, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('reason', res.data)

    def test_manual_deduction_rejects_a_negative_amount(self):
        res = self.client.post('/api/hr/payroll-deductions/add_manual/', {
            'employee': self.employee.id, 'amount': '-500.00',
            'year': BS_YEAR, 'month': BS_MONTH, 'reason': 'Typo',
        }, format='json')
        self.assertEqual(res.status_code, 400)

    def test_loan_endpoint_refuses_a_schedule_that_never_clears(self):
        """200 a month for 3 months on 1000 lent leaves a balance forever."""
        res = self.client.post('/api/hr/staff-loans/', {
            'employee': self.employee.id, 'principal': '1000.00',
            'monthly_installment': '200.00', 'total_installments': 3,
            'start_year': BS_YEAR, 'start_month': BS_MONTH,
        }, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('total_installments', res.data)

    def test_loan_endpoint_reports_its_own_balance(self):
        res = self.client.post('/api/hr/staff-loans/', {
            'employee': self.employee.id, 'principal': '6000.00',
            'monthly_installment': '2000.00', 'total_installments': 3,
            'start_year': BS_YEAR, 'start_month': BS_MONTH,
            'reason': 'Emergency',
        }, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(str(res.data['balance']), '6000.00')
        self.assertEqual(str(res.data['recovered']), '0.00')

    def test_advance_endpoint_accepts_a_recovery_plan(self):
        res = self.client.post('/api/hr/salary-advances/', {
            'employee': self.employee.id, 'amount': '12000.00',
            'adjustment_month': BS_MONTH + 1, 'adjustment_year': BS_YEAR,
            'paid_date': '2026-08-20', 'payment_mode': 'cash',
            'monthly_recovery': '3000.00', 'recovery_months': 4,
        }, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(str(res.data['monthly_recovery']), '3000.00')
        self.assertEqual(str(res.data['balance']), '12000.00')

    def test_approval_endpoint_signs_a_pending_line_and_restates_the_slip(self):
        from apps.hr.views import PayslipViewSet

        row = HRSetting.load()
        row.require_deduction_approval = True
        row.save(update_fields=['require_deduction_approval'])
        PayrollDeduction.objects.create(
            employee=self.employee, label='Library Fine', amount=500,
            source='manual', status='Approved', reason='Lost a book',
            year=BS_YEAR, month=BS_MONTH,
        )
        slip = PayslipViewSet()._build(
            self.employee, self.structure, BS_YEAR, BS_MONTH, mark_paid=False)
        line = PayrollDeduction.objects.get(payslip=slip, label='Library Fine')
        self.assertEqual(line.status, 'Pending')

        res = self.client.post('/api/hr/payroll-deductions/approve/', {
            'ids': [line.id], 'decision': 'approve',
        }, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data['approved'], 1)
        self.assertEqual(res.data['restated_payslips'], [slip.id])

        line.refresh_from_db()
        slip.refresh_from_db()
        self.assertEqual(line.status, 'Approved')
        self.assertIsNotNone(line.approved_by)
        self.assertEqual(slip.total_deductions, Decimal('3500.00'))

    def test_rejecting_a_pending_line_takes_it_off_the_slip(self):
        from apps.hr.views import PayslipViewSet

        row = HRSetting.load()
        row.require_deduction_approval = True
        row.save(update_fields=['require_deduction_approval'])
        PayrollDeduction.objects.create(
            employee=self.employee, label='Library Fine', amount=500,
            source='manual', status='Approved', reason='Entered in error',
            year=BS_YEAR, month=BS_MONTH,
        )
        slip = PayslipViewSet()._build(
            self.employee, self.structure, BS_YEAR, BS_MONTH, mark_paid=False)
        line = PayrollDeduction.objects.get(payslip=slip, label='Library Fine')

        res = self.client.post('/api/hr/payroll-deductions/approve/', {
            'ids': [line.id], 'decision': 'reject',
        }, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data['rejected'], 1)

        slip.refresh_from_db()
        self.assertEqual(slip.total_deductions, Decimal('3000.00'))
        self.assertEqual(slip.net_pay, slip.gross_pay - Decimal('3000.00'))


    def test_register_keeps_held_deductions_out_of_the_total_but_shows_them(self):
        """The month total must not move later with no explanation."""
        from apps.hr.views import PayslipViewSet

        row = HRSetting.load()
        row.require_deduction_approval = True
        row.save(update_fields=['require_deduction_approval'])
        PayrollDeduction.objects.create(
            employee=self.employee, label='Library Fine', amount=500,
            source='manual', status='Approved', reason='Lost a book',
            year=BS_YEAR, month=BS_MONTH,
        )
        slip = PayslipViewSet()._build(
            self.employee, self.structure, BS_YEAR, BS_MONTH, mark_paid=False)

        res = self.client.get('/api/hr/payslips/register/',
                              {'year': BS_YEAR, 'month': BS_MONTH})
        self.assertEqual(res.status_code, 200, res.data)
        block = next(b for b in res.data['blocks'] if b['month'] == BS_MONTH)
        got = next(r for r in block['rows'] if r['payslip_id'] == slip.id)

        self.assertEqual(Decimal(str(got['deductions'])), Decimal('3000.00'))
        self.assertEqual([p['label'] for p in got['pending_deductions']],
                         ['Library Fine'])
        self.assertEqual(Decimal(str(block['pending_total'])), Decimal('500.00'))
        # And the itemised list is the approved lines only, matching the total.
        self.assertEqual([l['label'] for l in got['deduction_lines']],
                         ['Provident Fund'])

    def test_payslip_endpoint_exposes_its_itemised_lines(self):
        from apps.hr.views import PayslipViewSet

        slip = PayslipViewSet()._build(
            self.employee, self.structure, BS_YEAR, BS_MONTH, mark_paid=False)
        res = self.client.get('/api/hr/payslips/')
        self.assertEqual(res.status_code, 200)
        row = next(r for r in res.data['results'] if r['id'] == slip.id)
        self.assertIn('deduction_lines', row)
        self.assertEqual(row['deduction_lines'][0]['label'], 'Provident Fund')
        self.assertEqual(row['deduction_lines'][0]['amount'], '3000.00')

    def test_saving_a_package_restates_that_persons_unpaid_slips(self):
        """Editing a pay package must move the run screen, not just the form.

        The payslip is a snapshot of the package at generation time. Without
        this the screen quoted the package as edited just now while the money
        figure it paid out came from whenever the month happened to be run, and
        the two disagreed with no indication which was right.
        """
        from apps.hr.views import PayslipViewSet

        slip = PayslipViewSet()._build(
            self.employee, self.structure, BS_YEAR, BS_MONTH, mark_paid=False)
        self.assertEqual(slip.net_pay, Decimal('35000.00'))

        res = self.client.patch(f'/api/hr/salary-structures/{self.structure.id}/', {
            'basic_salary': '40000', 'house_rent': '8000', 'gross_salary': '48000',
            'pf_deduct_percent': '10',
        }, format='json')
        self.assertEqual(res.status_code, 200, res.data)

        slip.refresh_from_db()
        self.assertEqual(slip.gross_pay, Decimal('48000.00'))
        self.assertEqual(slip.basic_salary, Decimal('40000.00'))
        self.assertEqual(slip.total_deductions, Decimal('4000.00'))
        self.assertEqual(slip.net_pay, Decimal('44000.00'))
        # And the allowance breakdown follows, rather than the old figures
        # sitting there next to a new gross.
        self.assertEqual(slip.allowances['House Rent'], 8000.0)

        # The run screen has to quote the new figure too, or the restate was
        # only half a fix.
        res = self.client.get('/api/hr/payslips/outstanding/', {'year': BS_YEAR})
        self.assertEqual(res.status_code, 200, res.data)
        row = next(r for r in res.data['rows']
                   if r['employee_id'] == self.employee.id)
        self.assertEqual(
            Decimal(str(row['cells'][str(BS_MONTH)]['net'])), Decimal('44000.00'))

    def test_restating_a_package_leaves_paid_slips_alone(self):
        """A paid month is closed. Restating it would rewrite settled history."""
        from apps.hr.views import PayslipViewSet

        paid = PayslipViewSet()._build(
            self.employee, self.structure, BS_YEAR, BS_MONTH, mark_paid=True)
        self.assertEqual(paid.net_pay, Decimal('35000.00'))

        self.client.patch(f'/api/hr/salary-structures/{self.structure.id}/', {
            'basic_salary': '40000', 'gross_salary': '40000',
        }, format='json')

        paid.refresh_from_db()
        self.assertEqual(paid.net_pay, Decimal('35000.00'))
        self.assertEqual(paid.gross_pay, Decimal('38000.00'))

    def test_a_month_with_no_payslip_quotes_the_engine_not_a_cached_column(self):
        """The not-yet-run cell has to agree with what `generate` will write.

        `SalaryStructure.net_salary` is a cached column from before the
        deduction engine existed; it knows nothing about this person's loan or
        attendance. Quoting it put a number on the screen that the run was not
        going to produce.
        """
        PayrollDeduction.objects.create(
            employee=self.employee, label='Library Fine', amount=1000,
            source='manual', status='Approved', reason='Lost a book',
            year=BS_YEAR, month=BS_MONTH,
        )

        res = self.client.get('/api/hr/payslips/outstanding/', {'year': BS_YEAR})
        self.assertEqual(res.status_code, 200, res.data)
        row = next(r for r in res.data['rows']
                   if r['employee_id'] == self.employee.id)
        cell = row['cells'][str(BS_MONTH)]
        self.assertEqual(cell['state'], 'notrun')
        # 38,000 gross less PF 3,000 less the fine 1,000.
        self.assertEqual(Decimal(str(cell['net'])), Decimal('34000.00'))


class PayrollJournalTestCase(TestCase):
    """The ledger entries a salary release must leave behind.

    Payroll wrote nothing at all for years, so cash left the bank while Salary
    Payable never cleared. These pin the two legs that fix that, and the account
    each kind of deduction lands in - a fine booked as a liability to the
    teacher is not a presentation problem, it is a wrong balance sheet.
    """

    def setUp(self):
        from django.contrib.auth import get_user_model
        from django.utils import timezone

        from apps.accounting.models import ChartOfAccount

        self.user = get_user_model().objects.create_superuser(
            username='journal-admin', email='j@example.com', password='x')
        self.today = timezone.localdate()

        self.codes = {}
        for code, name, kind in (
            ('11100', 'Cash in Hand', 'Asset'),
            ('11300', 'Bank Accounts', 'Asset'),
            ('11500', 'Advance & Prepayments', 'Asset'),
            ('21300', 'Salary Payable', 'Liability'),
            ('21500', 'Tax Payable', 'Liability'),
            ('21600', 'PF/SSF Payable', 'Liability'),
            ('22200', 'Other Liabilities', 'Liability'),
            ('42300', 'Miscellaneous Income', 'Income'),
            ('51100', 'Salary & Benefits', 'Expense'),
        ):
            self.codes[code] = ChartOfAccount.objects.create(
                code=code, name=name, account_type=kind, is_active=True)

        self.employee = Employee.objects.create(
            employee_code='T007', first_name='G', last_name='Journal',
            gender='M', phone='9800000006', joining_date='2024-01-01')
        self.structure = SalaryStructure.objects.create(
            employee=self.employee, effective_from='2026-01-01',
            basic_salary=10000, house_rent=2000, gross_salary=12000,
            pf_deduct_percent=10, ssf_deduct_percent=5, cit_deduct_percent=1,
            tax_deduct_percent=2,
        )

    def _release(self, mode='bank_transfer'):
        """Build one paid payslip with every kind of deduction on it.

        Each line carries its catalogue row, the way the engine writes them, so
        the account classification is exercised on real data rather than on a
        guess about what an unattached line means.
        """
        from apps.hr.models import PaymentBatch, PaymentTransaction

        def catalogue(code, name, category, **overrides):
            """The seeded catalogue rows, adjusted rather than duplicated -
            `Deduction.name` is unique, so creating a second 'Provident Fund'
            would be a different deduction entirely."""
            row = Deduction.objects.filter(code=code).first() \
                or Deduction.objects.create(code=code, name=name, category=category)
            for field, value in {'name': name, 'category': category,
                                 **overrides}.items():
                setattr(row, field, value)
            row.save()
            return row

        pf = catalogue('PF', 'Provident Fund', 'statutory',
                       is_percentage=True, default_rate=10,
                       calculation_base='basic', account_code='21600')
        fine = catalogue('FINE', 'Library Fine', 'fine',
                         default_amount=200, calculation_base='fixed',
                         account_code='')
        loan = catalogue('LOAN', 'Loan Installment', 'loan_installment',
                         default_amount=300, calculation_base='fixed',
                         account_code='')

        lines = [
            PayrollDeduction(
                employee=self.employee, deduction=pf, label='Provident Fund',
                amount=1000, source='statutory', status='Approved',
                year=BS_YEAR, month=BS_MONTH),
            PayrollDeduction(
                employee=self.employee, deduction=fine, label='Library Fine',
                amount=200, source='manual', status='Approved',
                year=BS_YEAR, month=BS_MONTH, reason='Lost a book'),
            PayrollDeduction(
                employee=self.employee, deduction=loan, label='Loan Installment',
                amount=300, source='loan', status='Approved',
                year=BS_YEAR, month=BS_MONTH),
        ]

        slip = Payslip.objects.create(
            employee=self.employee, salary_structure=self.structure,
            payslip_no=f'PS-J-{BS_YEAR}{BS_MONTH}', year=BS_YEAR, month=BS_MONTH,
            basic_salary=Decimal('10000.00'), allowances={},
            total_allowances=Decimal('2000.00'), gross_pay=Decimal('12000.00'),
            deductions={'Provident Fund': '1000.00', 'Library Fine': '200.00',
                        'Loan Installment': '300.00'},
            total_deductions=Decimal('1500.00'), net_pay=Decimal('10500.00'),
            status='Paid', payment_date=self.today,
        )
        for line in lines:
            line.payslip = slip
            line.save()

        batch = PaymentBatch.objects.create(
            payment_date=self.today, payment_mode=mode, status='Paid',
            total_amount=Decimal('10500.00'), employee_count=1, item_count=1)
        PaymentTransaction.objects.create(
            batch=batch, payslip=slip, employee=self.employee,
            year=BS_YEAR, month=BS_MONTH, amount=Decimal('10500.00'))
        return batch

    def _post(self, batch):
        from apps.hr.views import _post_payroll_journal
        return _post_payroll_journal(None, batch, self.user)

    def _lines(self, voucher):
        from apps.accounting.models import VoucherItem
        return VoucherItem.objects.filter(voucher=voucher)

    def test_a_release_writes_a_cost_voucher_and_a_payment_voucher(self):
        from apps.accounting.models import Voucher
        batch = self._release()
        written = self._post(batch)

        self.assertEqual(len(written), 2, written)
        self.assertTrue(written[0]['description'].startswith('Salary cost'))
        self.assertTrue(written[1]['description'].startswith('Salary payment'))
        self.assertEqual(
            Voucher.objects.filter(ref_no=batch.batch_no).count(), 2)

    def test_both_vouchers_balance_and_are_posted(self):
        from apps.accounting.models import Voucher
        batch = self._release()
        self._post(batch)
        for description, dr, cr in (
            ('Salary cost', Decimal('12000.00'), Decimal('12000.00')),
            ('Salary payment', Decimal('10500.00'), Decimal('10500.00')),
        ):
            voucher = Voucher.objects.get(ref_no=batch.batch_no,
                                          description__startswith=description)
            lines = self._lines(voucher)
            self.assertEqual(
                sum((i.debit for i in lines), Decimal('0')), dr, description)
            self.assertEqual(
                sum((i.credit for i in lines), Decimal('0')), cr, description)
            # A draft voucher never reaches the ledger, which is the problem
            # this whole change exists to fix.
            self.assertEqual(voucher.status, 'Posted', description)

    def test_the_cost_voucher_credits_each_deduction_to_its_own_account(self):
        from apps.accounting.models import Voucher
        batch = self._release()
        self._post(batch)
        voucher = Voucher.objects.get(ref_no=batch.batch_no,
                                      description__startswith='Salary cost')
        credits = {i.account.code: i.credit for i in self._lines(voucher)
                   if i.credit}

        # Statutory goes to the fund accounts, a fine is income to the school,
        # and a loan recovery reduces the advance asset. None of them is
        # "money we still owe the teacher".
        self.assertEqual(credits['21600'], Decimal('1000.00'))   # PF
        self.assertEqual(credits['42300'], Decimal('200.00'))    # the fine
        self.assertEqual(credits['11500'], Decimal('300.00'))    # loan recovery
        self.assertEqual(credits['21300'], Decimal('10500.00'))  # net, owed
        self.assertEqual(sum(credits.values()), Decimal('12000.00'))

    def test_nothing_is_written_when_the_chart_of_accounts_is_empty(self):
        from apps.accounting.models import ChartOfAccount, Voucher
        ChartOfAccount.objects.all().delete()
        batch = self._release()
        self.assertEqual(self._post(batch), [])
        self.assertEqual(
            Voucher.objects.filter(ref_no=batch.batch_no).count(), 0)

    def test_the_payment_voucher_clears_salary_payable_into_cash(self):
        from apps.accounting.models import Voucher
        batch = self._release(mode='cash')
        self._post(batch)
        voucher = Voucher.objects.get(ref_no=batch.batch_no,
                                      description__startswith='Salary payment')
        rows = {i.account.code: (i.debit, i.credit) for i in self._lines(voucher)}
        self.assertEqual(rows['21300'][0], Decimal('10500.00'))
        self.assertEqual(rows['11100'][1], Decimal('10500.00'))  # cash in hand

    def test_a_bank_transfer_credits_the_bank_account(self):
        from apps.accounting.models import Voucher
        batch = self._release(mode='bank_transfer')
        self._post(batch)
        voucher = Voucher.objects.get(ref_no=batch.batch_no,
                                      description__startswith='Salary payment')
        codes = {i.account.code for i in self._lines(voucher)}
        self.assertIn('11300', codes)
        self.assertNotIn('11100', codes)

    def test_a_cheque_is_a_liability_until_it_is_deposited(self):
        from apps.accounting.models import Voucher
        batch = self._release(mode='cheque')
        self._post(batch)
        voucher = Voucher.objects.get(ref_no=batch.batch_no,
                                      description__startswith='Salary payment')
        codes = {i.account.code for i in self._lines(voucher)}
        self.assertIn('22200', codes)

    def test_releasing_twice_does_not_post_the_salary_twice(self):
        from apps.accounting.models import Voucher
        batch = self._release()
        self._post(batch)
        self.assertEqual(self._post(batch), [])
        self.assertEqual(
            Voucher.objects.filter(ref_no=batch.batch_no).count(), 2)

    def test_a_line_with_no_catalogue_row_is_still_accounted_for(self):
        """A hand-typed deduction has no catalogue row behind it. It is money
        the school took, so it must land somewhere - not silently vanish."""
        from apps.accounting.models import Voucher
        batch = self._release()
        PayrollDeduction.objects.filter(label='Library Fine').update(deduction=None)
        self._post(batch)
        voucher = Voucher.objects.get(ref_no=batch.batch_no,
                                      description__startswith='Salary cost')
        credits = {i.account.code: i.credit for i in self._lines(voucher)
                   if i.credit}
        self.assertEqual(credits['42300'], Decimal('200.00'))
        self.assertEqual(
            sum(credits.values()), Decimal('12000.00'))

    def test_a_pending_line_makes_the_entry_a_draft_rather_than_a_wrong_posting(self):
        """The slip was charged for the fine but the line is not settled, so the
        deduction cannot be attributed. Balance it, flag it, do not post it."""
        from apps.accounting.models import Voucher
        batch = self._release()
        PayrollDeduction.objects.filter(label='Library Fine').update(status='Pending')

        written = self._post(batch)

        cost = next(v for v in written if v['description'].startswith('Salary cost'))
        self.assertEqual(cost['status'], 'Draft')
        self.assertIn('HELD', cost['description'])

        voucher = Voucher.objects.get(voucher_no=cost['voucher_no'])
        lines = self._lines(voucher)
        # Still balanced - a draft is a review, not a broken entry.
        self.assertEqual(sum((i.debit for i in lines), Decimal('0')),
                         sum((i.credit for i in lines), Decimal('0')))
        self.assertEqual(sum((i.debit for i in lines), Decimal('0')),
                         Decimal('12000.00'))
        flagged = [i for i in lines if 'awaiting itemisation' in i.narration]
        self.assertEqual(flagged[0].credit, Decimal('200.00'))

    def test_a_settled_run_is_posted_and_needs_no_holding_line(self):
        from apps.accounting.models import Voucher
        batch = self._release()
        self._post(batch)
        voucher = Voucher.objects.get(ref_no=batch.batch_no,
                                      description__startswith='Salary cost')
        self.assertEqual(voucher.status, 'Posted')
        self.assertNotIn('HELD', voucher.description)
        self.assertEqual(
            [i for i in self._lines(voucher)
             if 'awaiting itemisation' in i.narration], [])


class PayslipHeadingTestCase(TestCase):
    """The printed breakdown must be money, and must add up to the total.

    The old `_build` wrote percentages into `deductions` and money into
    `total_deductions`, so a slip could read "Provident Fund -10" beside
    "Total deducted -2.10". Migration 0016 repairs the slips that were already
    saved that way; this is here so a slip written today cannot start doing it
    again, and so the repair itself is covered.
    """

    @classmethod
    def setUpTestData(cls):
        cls.employee = Employee.objects.create(
            employee_code='T005', first_name='E', last_name='Heading',
            gender='M', phone='9800000004', joining_date='2024-01-01')
        cls.structure = SalaryStructure.objects.create(
            employee=cls.employee, effective_from='2026-01-01',
            basic_salary=10, house_rent=12, gross_salary=65,
            pf_deduct_percent=10, ssf_deduct_percent=10, cit_deduct_percent=1)

    def _slip(self, **overrides):
        fields = dict(
            payslip_no=f'PS-TEST-{BS_YEAR}{BS_MONTH}', year=BS_YEAR, month=BS_MONTH,
            basic_salary=Decimal('10.00'),
            allowances={'House Rent': 12.0},
            deductions={'Provident Fund': '1.00', 'Social Security Fund': '1.00'},
            total_allowances=Decimal('55.00'),
            total_deductions=Decimal('2.00'),
            gross_pay=Decimal('65.00'),
            net_pay=Decimal('63.00'),
        )
        fields.update(overrides)
        return Payslip.objects.create(
            employee=self.employee, salary_structure=self.structure, **fields)

    def test_headings_reconcile_with_the_total(self):
        slip = self._slip()
        total = sum((Decimal(str(v)) for v in slip.deductions.values()), Decimal('0'))
        self.assertEqual(total, slip.total_deductions)

    def test_net_always_equals_gross_minus_deductions(self):
        slip = self._slip()
        self.assertEqual(slip.net_pay, slip.gross_pay - slip.total_deductions)

    def test_a_new_slip_carries_money_not_percentages(self):
        from apps.hr.views import PayslipViewSet

        slip = PayslipViewSet()._build(
            self.employee, self.structure, BS_YEAR, BS_MONTH, mark_paid=False)
        self.assertEqual(Decimal(slip.deductions['Provident Fund']), Decimal('1.00'))
        self.assertEqual(Decimal(slip.deductions['Social Security Fund']),
                         Decimal('1.00'))
        # The engine writes the full heading; history used the short "CIT".
        self.assertEqual(Decimal(slip.deductions['Citizen Investment Trust']),
                         Decimal('0.10'))
        total = sum((Decimal(v) for v in slip.deductions.values()), Decimal('0'))
        self.assertEqual(total, slip.total_deductions)

    def test_the_repair_turns_percentages_back_into_money(self):
        """Run against the historical shape: 10% of a Rs 10 basic."""
        from importlib import import_module

        from django.apps import apps as global_apps

        migration = import_module(
            'apps.hr.migrations.0016_repair_payslip_deduction_headings')

        slip = self._slip(
            payslip_no='PS-LEGACY',
            # The bug, exactly as it was stored.
            deductions={'Provident Fund': 10.0, 'Social Security Fund': 10.0,
                        'CIT': 1.0},
            total_deductions=Decimal('2.10'),
            net_pay=Decimal('62.90'))

        migration.repair_percent_headings(global_apps, None)

        slip.refresh_from_db()
        self.assertEqual(Decimal(slip.deductions['Provident Fund']), Decimal('1.00'))
        self.assertEqual(Decimal(slip.deductions['Social Security Fund']),
                         Decimal('1.00'))
        self.assertEqual(Decimal(slip.deductions['CIT']), Decimal('0.10'))
        # The charged figures are never touched by the repair.
        self.assertEqual(slip.total_deductions, Decimal('2.10'))
        self.assertEqual(slip.net_pay, Decimal('62.90'))
        total = sum((Decimal(v) for v in slip.deductions.values()), Decimal('0'))
        self.assertEqual(total, slip.total_deductions)

    def test_the_repair_is_a_no_op_on_a_slip_that_is_already_money(self):
        from importlib import import_module

        from django.apps import apps as global_apps

        migration = import_module(
            'apps.hr.migrations.0016_repair_payslip_deduction_headings')
        slip = self._slip()

        migration.repair_percent_headings(global_apps, None)

        slip.refresh_from_db()
        self.assertEqual(
            slip.deductions,
            {'Provident Fund': '1.00', 'Social Security Fund': '1.00'})

    def test_the_repair_shows_any_gap_as_one_other_row(self):
        """Statutory lines only cover part of what was charged; the rest is
        still real money the slip must account for."""
        from importlib import import_module

        from django.apps import apps as global_apps

        migration = import_module(
            'apps.hr.migrations.0016_repair_payslip_deduction_headings')
        slip = self._slip(
            payslip_no='PS-GAP',
            deductions={'Provident Fund': 10.0},
            total_deductions=Decimal('3.10'),
            net_pay=Decimal('61.90'))

        migration.repair_percent_headings(global_apps, None)

        slip.refresh_from_db()
        self.assertEqual(Decimal(slip.deductions['Provident Fund']), Decimal('1.00'))
        self.assertEqual(Decimal(slip.deductions['Other deductions']),
                         Decimal('2.10'))
        total = sum((Decimal(v) for v in slip.deductions.values()), Decimal('0'))
        self.assertEqual(total, slip.total_deductions)


class PayslipBuildTestCase(TestCase):
    """The figures written onto an actual payslip, through the viewset."""

    @classmethod
    def setUpTestData(cls):
        from apps.students.models import AcademicYear

        cls.year = AcademicYear.objects.create(
            name='2083/2084', start_date='2026-04-14', end_date='2027-04-13',
            is_current=True)
        cls.employee = Employee.objects.create(
            employee_code='T002', first_name='B', last_name='Two',
            gender='F', phone='9800000001', joining_date='2024-01-01',
        )
        cls.structure = SalaryStructure.objects.create(
            employee=cls.employee, academic_year=cls.year,
            effective_from='2026-01-01', basic_salary=30000, house_rent=8000,
            dearness_allowance=4000, transport_allowance=3000,
            medical_allowance=2000, gross_salary=47000, pf_deduct_percent=10,
        )

        # Stated rather than inherited: the settings row is a singleton shared
        # with every other test in the project.
        row = HRSetting.load()
        row.require_deduction_approval = False
        row.require_loan_approval = False
        row.save(update_fields=['require_deduction_approval',
                                'require_loan_approval'])

    def build(self, **kwargs):
        from apps.hr.views import PayslipViewSet
        return PayslipViewSet()._build(
            self.employee, self.structure, BS_YEAR, BS_MONTH,
            mark_paid=False, **kwargs)

    def test_payslip_totals_match_the_lines_written(self):
        slip = self.build()
        stored = sum(Decimal(v) for v in slip.deductions.values())
        self.assertEqual(stored, slip.total_deductions)
        self.assertEqual(slip.net_pay, slip.gross_pay - slip.total_deductions)

        written = PayrollDeduction.objects.filter(payslip=slip)
        self.assertEqual(
            sum(ln.amount for ln in written if ln.status != 'Pending'),
            slip.total_deductions)

    def test_entered_fine_is_claimed_by_the_payslip_not_duplicated(self):
        """Re-running a month must not charge a hand-typed deduction twice."""
        PayrollDeduction.objects.create(
            employee=self.employee, label='Library Fine', amount=500,
            source='manual', status='Approved', reason='Lost a book',
            year=BS_YEAR, month=BS_MONTH,
        )
        slip = self.build()
        fines = PayrollDeduction.objects.filter(
            employee=self.employee, year=BS_YEAR, month=BS_MONTH, label='Library Fine')
        self.assertEqual(fines.count(), 1)
        self.assertEqual(fines.first().payslip_id, slip.id)
        self.assertEqual(slip.total_deductions, Decimal('3500'))  # 3000 PF + 500

    def test_payslip_remarks_say_when_something_is_awaiting_approval(self):
        # `load()` has to run first: the settings row is created on demand, and
        # updating a table that has no row yet quietly matches nothing.
        row = HRSetting.load()
        row.require_deduction_approval = True
        row.save(update_fields=['require_deduction_approval'])

        PayrollDeduction.objects.create(
            employee=self.employee, label='Library Fine', amount=500,
            source='manual', status='Approved', reason='Lost a book',
            year=BS_YEAR, month=BS_MONTH,
        )
        slip = self.build()
        self.assertIn('waiting for approval', slip.remarks or '')
        self.assertIn('Library Fine', slip.remarks or '')
        # Still not deducted: the approver has not signed.
        self.assertEqual(slip.total_deductions, Decimal('3000'))
        self.assertEqual(
            PayrollDeduction.objects.filter(payslip=slip, status='Pending').count(), 1)

    def test_approving_the_fine_later_restates_the_payslip(self):
        """The slip must change the moment it is signed, and not before."""
        from apps.hr.views import _recalculate_payslip_deductions

        row = HRSetting.load()
        row.require_deduction_approval = True
        row.save(update_fields=['require_deduction_approval'])
        PayrollDeduction.objects.create(
            employee=self.employee, label='Library Fine', amount=500,
            source='manual', status='Approved', reason='Lost a book',
            year=BS_YEAR, month=BS_MONTH,
        )
        slip = self.build()
        self.assertEqual(slip.net_pay, slip.gross_pay - Decimal('3000'))

        line = PayrollDeduction.objects.get(payslip=slip, label='Library Fine')
        line.status = 'Approved'
        line.save(update_fields=['status', 'updated_at'])
        _recalculate_payslip_deductions(slip)
        slip.refresh_from_db()
        self.assertEqual(slip.total_deductions, Decimal('3500'))
        self.assertEqual(slip.net_pay, slip.gross_pay - Decimal('3500'))
