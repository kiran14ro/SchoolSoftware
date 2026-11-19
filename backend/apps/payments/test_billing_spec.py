"""Billing-spec tests: percentage/fixed discount, fine, partial/full/
over payment, previous due, advance, history protection, validation.

Mirrors the specification examples exactly:
  Tuition 1600, 10% (=160), fine 100 -> net 1540, pay 1000 -> due 540.
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.fees.models import (
    CarryForwardDue, FeeHead, FeeStructure, Invoice, InvoiceItem,
    StudentFeeSetup,
)
from apps.fees.money import (
    discount_label, line_due, line_net, pct_amount,
)
from apps.payments.models import Payment
from apps.payments.services import build_payment_receipt
from apps.school.models import SchoolProfile
from apps.students.models import AcademicYear, ClassRoom, Student

User = get_user_model()


class BillingSpecTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            username='billingadmin', password='testpass123', role='ADMIN'
        )
        self.client.force_authenticate(self.user)

        SchoolProfile.objects.create(name='Test School', carry_forward_dues=True)

        self.prev = AcademicYear.objects.create(
            name='2082/2083', start_date='2025-04-14', end_date='2026-04-13',
            is_current=False,
        )
        self.year = AcademicYear.objects.create(
            name='2083/2084', start_date='2026-04-14', end_date='2027-04-13',
            is_current=True,
        )
        self.room = ClassRoom.objects.create(name='One', order=4)
        self.student = Student.objects.create(
            admission_no='B100', first_name='Bill', last_name='Spec',
            current_class=self.room, is_active=True,
        )
        self.tuition = FeeHead.objects.create(
            name='Tuition', code='TUI', condition='monthly', frequency='monthly',
            collection_months='Baisakh,Jestha,Ashadh,Shrawan,Bhadra,Ashwin',
        )
        self.computer = FeeHead.objects.create(
            name='Computer', code='COM', condition='computer_lab',
            frequency='monthly',
            collection_months='Baisakh,Jestha,Ashadh,Shrawan,Bhadra,Ashwin',
        )
        self.library = FeeHead.objects.create(
            name='Library', code='LIB', condition='library',
            frequency='monthly',
            collection_months='Baisakh,Jestha,Ashadh,Shrawan,Bhadra,Ashwin',
        )
        for head, amount in ((self.tuition, 1600), (self.computer, 900), (self.library, 500)):
            FeeStructure.objects.create(
                class_room=self.room, fee_head=head,
                academic_year=self.year, amount=Decimal(str(amount)),
            )

    def _invoice(self, lines):
        """lines: [(fee_head, month, amount)]. Returns invoice with items."""
        inv = Invoice.objects.create(
            student=self.student, academic_year=self.year,
            invoice_no=f'INV-{Invoice.objects.count() + 1:06d}',
            issue_date='2026-04-14', due_date='2026-04-30',
        )
        for head, month, amount in lines:
            InvoiceItem.objects.create(
                invoice=inv, fee_head=head, amount=Decimal(str(amount)),
                month=month,
            )
        return inv

    def _item(self, inv, head, month):
        return InvoiceItem.objects.get(invoice=inv, fee_head=head, month=month)

    def _record(self, amount, inv, heads_months, **kw):
        payload = {
            'student_id': self.student.id,
            'academic_year_id': self.year.id,
            'date': '2026-05-01',
            'date_bs': '2083-01-17',
            'amount': str(amount),
            'payment_mode': 'cash',
            'invoice_items': [
                {'invoice_id': inv.id, 'fee_head_id': h.id, 'month': m}
                for h, m in heads_months
            ],
        }
        payload.update(kw)
        return self.client.post('/api/payments/record/', payload, format='json')

    # TEST 1: percentage math (centralized, no float errors) ---------------
    def test_percentage_math(self):
        self.assertEqual(pct_amount(1600, 10), Decimal('160'))
        self.assertEqual(pct_amount(1599, 7.5), Decimal('120'))
        self.assertEqual(pct_amount(1600, 100), Decimal('1600'))
        self.assertEqual(pct_amount(1600, 0), Decimal('0'))
        self.assertEqual(line_net(1600, 160, 100), Decimal('1540'))
        self.assertEqual(line_due(1600, 160, 100, 1000), Decimal('540'))
        self.assertEqual(line_due(1600, 160, 100, 9999), Decimal('0'))
        with self.assertRaises(ValueError):
            pct_amount(1600, 101)
        with self.assertRaises(ValueError):
            pct_amount(1600, -1)
        with self.assertRaises(ValueError):
            pct_amount(1600, float('nan'))
        with self.assertRaises(ValueError):
            pct_amount(1600, float('inf'))
        self.assertEqual(discount_label('percentage', 10, 160), '10% (Rs.160)')
        self.assertEqual(discount_label('fixed', 0, 160), 'Rs.160')
        self.assertEqual(discount_label('fixed', 0, 0), '')

    # TEST 2: fixed discount + fine ---------------------------------------
    def test_fixed_discount_and_fine(self):
        inv = self._invoice([(self.tuition, 'Bhadra', 1600)])
        resp = self._record(1500, inv, [(self.tuition, 'Bhadra')],
                            discount_fixed=200, fine=100)
        self.assertEqual(resp.status_code, 201, resp.content)
        item = self._item(inv, self.tuition, 'Bhadra')
        self.assertEqual(item.discount, Decimal('200.00'))
        self.assertEqual(item.discount_type, 'fixed')
        self.assertEqual(item.fine, Decimal('100.00'))
        self.assertEqual(item.amount_paid, Decimal('1500.00'))
        inv.refresh_from_db()
        self.assertEqual(inv.status, 'paid')

    # TEST 3: percentage discount + fine + partial -------------------------
    def test_percentage_discount_partial(self):
        inv = self._invoice([(self.tuition, 'Bhadra', 1600)])
        resp = self._record(1000, inv, [(self.tuition, 'Bhadra')],
                            discount_pct=10, fine=100)
        self.assertEqual(resp.status_code, 201, resp.content)
        item = self._item(inv, self.tuition, 'Bhadra')
        self.assertEqual(item.discount, Decimal('160.00'))
        self.assertEqual(item.discount_type, 'percentage')
        self.assertEqual(item.discount_value, Decimal('10.00'))
        self.assertEqual(item.fine, Decimal('100.00'))
        self.assertEqual(item.amount_paid, Decimal('1000.00'))
        inv.refresh_from_db()
        self.assertEqual(inv.status, 'partial')

        pay_id = resp.json()['receipt']['payment_id']
        receipt = build_payment_receipt(Payment.objects.get(id=pay_id))
        row = receipt['current_items'][0]
        self.assertEqual(row['discount_type'], 'percentage')
        self.assertEqual(str(row['net']), '1540.00')
        self.assertEqual(str(receipt['summary']['remaining_due']), '540.00')

    # Percentage per line: 160 + 90 + 50 = 300; 3000 - 300 + 150 = 2850.
    def test_multi_head_summary(self):
        inv = self._invoice([
            (self.tuition, 'Bhadra', 1600),
            (self.computer, 'Bhadra', 900),
            (self.library, 'Bhadra', 500),
        ])
        resp = self._record(
            2155, inv,
            [(self.tuition, 'Bhadra'), (self.computer, 'Bhadra'), (self.library, 'Bhadra')],
            discount_pct=10, discount_fixed=0, fine=150)
        self.assertEqual(resp.status_code, 201, resp.content)
        body = resp.json()
        payment = Payment.objects.get(id=body['receipt']['payment_id'])
        self.assertEqual(payment.discount, Decimal('300.00'))
        self.assertEqual(payment.discount_pct, Decimal('10.00'))
        receipt = build_payment_receipt(payment)
        self.assertEqual(str(receipt['summary']['remaining_due']), '695.00')

    # Spec fixed-share summary: 3000 - 205 + 150 = 2945; - 2155 = 790 -----
    def test_fixed_share_summary(self):
        inv = self._invoice([
            (self.tuition, 'Bhadra', 1600),
            (self.computer, 'Bhadra', 900),
            (self.library, 'Bhadra', 500),
        ])
        resp = self._record(
            2155, inv,
            [(self.tuition, 'Bhadra'), (self.computer, 'Bhadra'), (self.library, 'Bhadra')],
            discount_fixed=205, fine=150)
        self.assertEqual(resp.status_code, 201, resp.content)
        body = resp.json()
        payment = Payment.objects.get(id=body['receipt']['payment_id'])
        self.assertEqual(payment.discount, Decimal('205.00'))
        receipt = build_payment_receipt(payment)
        self.assertEqual(str(receipt['summary']['remaining_due']), '790.00')

    # TEST 4: previous due settled first -----------------------------------
    def test_previous_due_allocation(self):
        cf = CarryForwardDue.objects.create(
            student=self.student, from_academic_year=self.prev,
            to_academic_year=self.year, fee_head=self.tuition,
            fee_head_name='Tuition', original_amount=Decimal('540.00'),
            paid_amount=Decimal('0.00'), due_amount=Decimal('540.00'),
            amount_settled=Decimal('0.00'), is_fully_settled=False,
        )
        inv = self._invoice([(self.tuition, 'Ashwin', 1600)])
        resp = self._record(1000, inv, [(self.tuition, 'Ashwin')])
        self.assertEqual(resp.status_code, 201, resp.content)
        cf.refresh_from_db()
        self.assertEqual(cf.amount_settled, Decimal('540.00'))
        self.assertTrue(cf.is_fully_settled)
        item = self._item(inv, self.tuition, 'Ashwin')
        self.assertEqual(item.amount_paid, Decimal('460.00'))
        receipt = build_payment_receipt(Payment.objects.get(
            id=resp.json()['receipt']['payment_id']))
        self.assertEqual(str(receipt['summary']['prev_paid']), '540.00')
        self.assertEqual(str(receipt['summary']['current_paid']), '460.00')
        self.assertEqual(str(receipt['summary']['remaining_due']), '1140.00')

    # TEST 5: overpayment becomes advance ----------------------------------
    def test_overpayment_advance(self):
        inv = self._invoice([(self.tuition, 'Bhadra', 1600)])
        resp = self._record(1700, inv, [(self.tuition, 'Bhadra')],
                            discount_pct=10, fine=100)
        self.assertEqual(resp.status_code, 201, resp.content)
        payment = Payment.objects.get(id=resp.json()['receipt']['payment_id'])
        self.assertEqual(payment.advance, Decimal('160.00'))
        receipt = build_payment_receipt(payment)
        self.assertEqual(str(receipt['summary']['remaining_due']), '0.00')

    # TEST 6: class fee change never rewrites history ----------------------
    def test_history_protected_from_fee_change(self):
        inv = self._invoice([(self.tuition, 'Bhadra', 1600)])
        resp = self._record(1000, inv, [(self.tuition, 'Bhadra')],
                            discount_pct=10, fine=100)
        self.assertEqual(resp.status_code, 201, resp.content)
        payment = Payment.objects.get(id=resp.json()['receipt']['payment_id'])
        before = build_payment_receipt(payment)

        fs = FeeStructure.objects.get(
            class_room=self.room, fee_head=self.tuition, academic_year=self.year)
        fs.amount = Decimal('1800.00')
        fs.save()

        payment.refresh_from_db()
        after = build_payment_receipt(payment)
        self.assertEqual(before['current_items'], after['current_items'])
        self.assertEqual(before['summary'], after['summary'])
        item = self._item(inv, self.tuition, 'Bhadra')
        self.assertEqual(item.amount, Decimal('1600.00'))
        self.assertEqual(item.discount, Decimal('160.00'))

    # TEST 7: discount-config change never rewrites history ----------------
    def test_history_protected_from_discount_change(self):
        StudentFeeSetup.objects.create(
            student=self.student, fee_head=self.tuition,
            academic_year=self.year, discount_pct=Decimal('10.00'),
        )
        res = self.client.post('/api/fees/invoices/generate/', {
            'student_ids': [self.student.id], 'academic_year': self.year.id,
            'fee_head_ids': [self.tuition.id], 'months': ['Bhadra'],
            'issue_date': '2026-04-14', 'due_date': '2026-04-30',
        }, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        inv_id = res.json()['invoices'][0]['id']
        inv = Invoice.objects.get(id=inv_id)
        item = inv.items.get(fee_head=self.tuition)
        self.assertEqual(item.discount, Decimal('160.00'))
        self.assertEqual(item.discount_type, 'percentage')
        self.assertEqual(item.discount_value, Decimal('10.00'))

        resp = self._record(1000, inv, [(self.tuition, 'Bhadra')])
        self.assertEqual(resp.status_code, 201, resp.content)
        payment = Payment.objects.get(id=resp.json()['receipt']['payment_id'])
        before = build_payment_receipt(payment)

        setup = StudentFeeSetup.objects.get(
            student=self.student, fee_head=self.tuition,
            academic_year=self.year)
        setup.discount_pct = Decimal('20.00')
        setup.save()

        self.assertEqual(
            build_payment_receipt(
                Payment.objects.get(id=payment.id))['current_items'],
            before['current_items'])

    # TEST 8: 100% discount ------------------------------------------------
    def test_full_percent_discount(self):
        inv = self._invoice([(self.tuition, 'Bhadra', 1600)])
        resp = self._record(100, inv, [(self.tuition, 'Bhadra')],
                            discount_pct=100)
        self.assertEqual(resp.status_code, 201, resp.content)
        payment = Payment.objects.get(id=resp.json()['receipt']['payment_id'])
        # Net 0 before fine; 100 cash becomes advance, nothing due.
        self.assertEqual(payment.advance, Decimal('100.00'))
        receipt = build_payment_receipt(payment)
        self.assertEqual(str(receipt['summary']['remaining_due']), '0.00')

    def test_full_percent_discount_with_fine(self):
        inv = self._invoice([(self.tuition, 'Bhadra', 1600)])
        resp = self._record(50, inv, [(self.tuition, 'Bhadra')],
                            discount_pct=100, fine=50)
        self.assertEqual(resp.status_code, 201, resp.content)
        receipt = build_payment_receipt(Payment.objects.get(
            id=resp.json()['receipt']['payment_id']))
        self.assertEqual(str(receipt['summary']['remaining_due']), '0.00')

    # Validation ------------------------------------------------------------
    def test_discount_validation(self):
        inv = self._invoice([(self.tuition, 'Bhadra', 1600)])
        sel = [(self.tuition, 'Bhadra')]
        self.assertEqual(
            self._record(100, inv, sel, discount_pct=101).status_code, 400)
        self.assertEqual(
            self._record(100, inv, sel, discount_pct=-5).status_code, 400)
        self.assertEqual(
            self._record(100, inv, sel, discount_fixed=2000).status_code, 400)
        self.assertEqual(
            self._record(100, inv, sel, fine=-10).status_code, 400)
        self.assertEqual(
            self._record('nan', inv, sel).status_code, 400)

    # Idempotency: same key twice == one payment -----------------------------
    def test_idempotent_replay(self):
        inv = self._invoice([(self.tuition, 'Bhadra', 1600)])
        key = 'bill-spec-key-001'
        first = self._record(1000, inv, [(self.tuition, 'Bhadra')],
                             discount_pct=10, fine=100, idempotency_key=key)
        self.assertEqual(first.status_code, 201, first.content)
        second = self._record(1000, inv, [(self.tuition, 'Bhadra')],
                              discount_pct=10, fine=100, idempotency_key=key)
        self.assertEqual(second.status_code, 201, second.content)
        self.assertTrue(second.json().get('duplicate'))
        self.assertEqual(
            Payment.objects.filter(student=self.student).count(), 1)

    # Deleted/waived charges never resurface ---------------------------------
    def _fee_calc(self, month='Ashwin'):
        res = self.client.get('/api/fees/invoices/fee_calculation/', {
            'student_id': self.student.id, 'academic_year': self.year.id,
            'current_bs_month': month,
        })
        self.assertEqual(res.status_code, 200, res.content)
        return res.json()

    def test_deleted_charge_stays_deleted(self):
        inv = self._invoice([(self.tuition, 'Bhadra', 1600)])
        before = self._fee_calc(month='Bhadra')
        # 5 months x (1600+900+500) = 15000. Without a tombstone the deleted
        # line would resurface as a virtual projection (grand unchanged).
        self.assertEqual(Decimal(str(before['grand_due'])), Decimal('15000.00'))

        res = self.client.post('/api/fees/invoices/delete-items/', {
            'student_id': self.student.id, 'academic_year': self.year.id,
            'items': [{'fee_head_id': self.tuition.id, 'month': 'Bhadra',
                       'invoice_id': inv.id}],
        }, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()['deleted_items'], 1)

        after = self._fee_calc(month='Bhadra')
        self.assertEqual(Decimal(str(after['grand_due'])), Decimal('13400.00'))
        self.assertEqual(len(after['waived']), 1)
        self.assertEqual(after['waived'][0]['fee_head_name'], 'Tuition')
        self.assertEqual(after['waived'][0]['month'], 'Bhadra')

        # Regeneration must refuse while waived.
        gen = self.client.post('/api/fees/invoices/generate/', {
            'student_ids': [self.student.id], 'academic_year': self.year.id,
            'fee_head_ids': [self.tuition.id], 'months': ['Bhadra'],
            'issue_date': '2026-04-14', 'due_date': '2026-04-30',
        }, format='json')
        self.assertEqual(gen.status_code, 201, gen.content)
        skipped = [s for s in gen.json()['skipped']
                   if s.get('month') == 'Bhadra']
        self.assertTrue(skipped)
        self.assertEqual(skipped[0]['reason'], 'deleted')

    def test_restore_brings_charge_back(self):
        inv = self._invoice([(self.tuition, 'Bhadra', 1600)])
        self.client.post('/api/fees/invoices/delete-items/', {
            'student_id': self.student.id, 'academic_year': self.year.id,
            'items': [{'fee_head_id': self.tuition.id, 'month': 'Bhadra',
                       'invoice_id': inv.id}],
        }, format='json')
        self.assertEqual(Decimal(str(self._fee_calc(month='Bhadra')['grand_due'])), Decimal('13400.00'))

        res = self.client.post('/api/fees/invoices/restore-items/', {
            'student_id': self.student.id, 'academic_year': self.year.id,
            'items': [{'fee_head_id': self.tuition.id, 'month': 'Bhadra'}],
        }, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()['restored_items'], 1)
        calc = self._fee_calc(month='Bhadra')
        self.assertEqual(Decimal(str(calc['grand_due'])), Decimal('15000.00'))
        self.assertEqual(calc['waived'], [])

    def test_virtual_projection_can_be_waived(self):
        calc = self._fee_calc(month='Baisakh')
        self.assertEqual(Decimal(str(calc['grand_due'])), Decimal('3000.00'))  # 1600+900+500
        res = self.client.post('/api/fees/invoices/delete-items/', {
            'student_id': self.student.id, 'academic_year': self.year.id,
            'items': [{'fee_head_id': self.tuition.id, 'month': 'Baisakh',
                       'invoice_id': 0}],
        }, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()['waived_items'], 1)
        calc = self._fee_calc(month='Baisakh')
        self.assertEqual(Decimal(str(calc['grand_due'])), Decimal('1400.00'))

    # Paying out of order is allowed; the older debt is preserved ---------------
    def test_paying_a_newer_month_keeps_the_older_dues_intact(self):
        """A family that can only afford this month must still be able to pay
        it. Refusing would push them into arrears on a charge they did pay, so
        the engine takes the cash for the month asked for and leaves the older
        dues outstanding - it does not quietly settle or silently drop them.

        This is the opposite of the rule an earlier draft of this spec
        expected ("Older unpaid dues" -> 400). `fees.tests.ExactScenarioTests`
        pins the real behaviour as "debt preservation", and that is what the
        rest of the suite depends on.
        """
        inv = self._invoice([
            (self.tuition, 'Baisakh', 1600),
            (self.tuition, 'Bhadra', 1600),
        ])

        # Bhadra paid while Baisakh is left open.
        resp = self._record(1600, inv, [(self.tuition, 'Bhadra')])
        self.assertEqual(resp.status_code, 201, resp.content)

        # Bhadra is settled...
        self.assertEqual(self._item(inv, self.tuition, 'Bhadra').amount_paid,
                         Decimal('1600.00'))
        # ...and Baisakh still owes the whole thing. Nothing was swept into it,
        # and nothing was forgiven.
        self.assertEqual(self._item(inv, self.tuition, 'Baisakh').amount_paid,
                         Decimal('0.00'))
        self.assertEqual(self._item(inv, self.tuition, 'Baisakh').balance,
                         Decimal('1600.00'))

    def test_allocation_within_one_payment_still_runs_oldest_first(self):
        """Choosing which months to pay is the cashier's call; once chosen, the
        cash lands on them oldest-first so any shortfall stays in the newest."""
        inv = self._invoice([
            (self.tuition, 'Baisakh', 500),
            (self.tuition, 'Jestha', 700),
            (self.tuition, 'Ashadh', 300),
        ])
        # 900 of cash against 1500 of selected dues.
        resp = self._record(900, inv, [
            (self.tuition, 'Baisakh'), (self.tuition, 'Jestha'),
            (self.tuition, 'Ashadh'),
        ])
        self.assertEqual(resp.status_code, 201, resp.content)

        # Baisakh cleared, Jestha took 400, Ashadh untouched.
        self.assertEqual(self._item(inv, self.tuition, 'Baisakh').amount_paid,
                         Decimal('500.00'))
        self.assertEqual(self._item(inv, self.tuition, 'Jestha').amount_paid,
                         Decimal('400.00'))
        self.assertEqual(self._item(inv, self.tuition, 'Ashadh').amount_paid,
                         Decimal('0.00'))

    def test_reversal_clears_discount_basis(self):
        inv = self._invoice([(self.tuition, 'Bhadra', 1600)])
        resp = self._record(1000, inv, [(self.tuition, 'Bhadra')],
                            discount_pct=10, fine=100)
        pay_id = resp.json()['receipt']['payment_id']
        rev = self.client.post(f'/api/payments/{pay_id}/reverse/', {}, format='json')
        self.assertEqual(rev.status_code, 200, rev.content)
        item = self._item(inv, self.tuition, 'Bhadra')
        self.assertEqual(item.discount, Decimal('0.00'))
        self.assertEqual(item.discount_type, 'fixed')
        self.assertEqual(item.discount_value, Decimal('0.00'))
        self.assertEqual(item.fine, Decimal('0.00'))
        self.assertEqual(item.amount_paid, Decimal('0.00'))

    # Amount in words comes from cash received --------------------------------
    def test_amount_in_words_from_received(self):
        inv = self._invoice([(self.tuition, 'Bhadra', 1600)])
        resp = self._record(1000, inv, [(self.tuition, 'Bhadra')],
                            discount_pct=10, fine=100)
        receipt = build_payment_receipt(Payment.objects.get(
            id=resp.json()['receipt']['payment_id']))
        self.assertIn('Thousand', receipt['amount_in_words'])
