"""Spec tests for the fee accounting engine.

Covers the accounting contract:
  net = gross - discount + fine
  oldest-due-first allocation (carry-forward, then current lines)
  advance ONLY when cash received > total payable
  prior advance consumed oldest-first, exactly once
  immutable per-payment snapshots + balanced receipt equations
  atomic validation + idempotent submission
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.fees.models import (AdvancePayment, AdvanceUsage, CarryForwardDue,
                              FeeHead, FeeStructure, Invoice, InvoiceItem)
from apps.fees.services import FeeCalculationService
from apps.payments.models import Payment
from apps.payments.services import (amount_in_words, build_payment_receipt,
                                    process_payment)
from apps.school.models import SchoolProfile
from apps.students.models import AcademicYear, ClassRoom, Student

User = get_user_model()


class AccountingSpecTests(TestCase):

    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            username='specadmin', password='testpass123', role='ADMIN'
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
        self.room = ClassRoom.objects.create(name='SpecRoom', order=11)
        self.student = Student.objects.create(
            admission_no='SPEC1', first_name='Spec', last_name='Student',
            current_class=self.room, is_active=True,
        )
        self.tuition = FeeHead.objects.create(
            name='Tuition', code='TUS', condition='monthly', frequency='monthly',
            collection_months='Bhadra,Ashwin',
        )
        FeeStructure.objects.create(
            class_room=self.room, fee_head=self.tuition,
            academic_year=self.year, amount=Decimal('1600.00'),
        )
        self._inv_seq = 0

    def _make_invoice(self, items):
        """items: list of (month, amount). Returns invoice."""
        self._inv_seq += 1
        invoice = Invoice.objects.create(
            student=self.student,
            academic_year=self.year,
            invoice_no=f'SPEC-INV-{self._inv_seq:04d}',
            issue_date='2026-04-14',
            due_date='2026-04-30',
        )
        for month, amount in items:
            InvoiceItem.objects.create(
                invoice=invoice, fee_head=self.tuition,
                amount=Decimal(str(amount)), month=month,
            )
        return invoice

    def _select(self, invoice, *months):
        return [{
            'invoice_id': invoice.id,
            'fee_head_id': self.tuition.id,
            'month': m,
        } for m in months]

    def _cf(self, month, amount):
        return CarryForwardDue.objects.create(
            student=self.student,
            from_academic_year=self.prev,
            to_academic_year=self.year,
            fee_head=self.tuition,
            fee_head_name='Tuition',
            month=month,
            original_amount=Decimal(str(amount)),
            paid_amount=Decimal('0.00'),
            due_amount=Decimal(str(amount)),
            amount_settled=Decimal('0.00'),
            is_fully_settled=False,
        )

    def _pay(self, amount, invoice_items=None, discount=0, fine=0, **kw):
        return process_payment(
            student=self.student, academic_year=self.year,
            amount=Decimal(str(amount)), payment_mode='cash',
            date='2026-08-10', date_bs='2083-04-25',
            discount=Decimal(str(discount)), fine=Decimal(str(fine)),
            invoice_items=invoice_items or [], **kw,
        )

    # TEST 1: net = 1600 - 100 + 50 = 1550; pay 1000 -> due 550, advance 0
    def test_01_net_formula_and_partial_due(self):
        inv = self._make_invoice([('Bhadra', 1600)])
        result = self._pay(1000, self._select(inv, 'Bhadra'), discount=100, fine=50)
        payment = result['payment']
        self.assertEqual(payment.advance, Decimal('0.00'))

        item = InvoiceItem.objects.get(invoice=inv)
        self.assertEqual(item.net_amount, Decimal('1550.00'))
        self.assertEqual(item.amount_paid, Decimal('1000.00'))
        self.assertEqual(item.balance, Decimal('550.00'))

        receipt = build_payment_receipt(payment)
        s = receipt['summary']
        self.assertEqual(Decimal(s['total_payable']), Decimal('1550.00'))
        self.assertEqual(Decimal(s['cash_received']), Decimal('1000.00'))
        self.assertEqual(Decimal(s['remaining_due']), Decimal('550.00'))
        self.assertEqual(Decimal(s['new_advance']), Decimal('0.00'))
        self.assertTrue(s['balanced'])
        # snapshots stored
        pi = payment.items.get()
        self.assertEqual(pi.gross_amount, Decimal('1600.00'))
        self.assertEqual(pi.net_payable, Decimal('1550.00'))
        self.assertEqual(pi.paid_before, Decimal('0.00'))
        self.assertEqual(pi.due_after, Decimal('550.00'))

    # TEST 2: Bhadra CF 550 + Ashwin 1600; pay 1000 -> 550 + 450, Ashwin due 1150
    def test_02_previous_due_settled_first(self):
        self._cf('Bhadra', 550)
        inv = self._make_invoice([('Ashwin', 1600)])
        result = self._pay(1000, self._select(inv, 'Ashwin'))
        payment = result['payment']
        self.assertEqual(result['carry_forward_settled'], Decimal('550.00'))
        self.assertEqual(payment.advance, Decimal('0.00'))

        item = InvoiceItem.objects.get(invoice=inv)
        self.assertEqual(item.amount_paid, Decimal('450.00'))
        self.assertEqual(item.balance, Decimal('1150.00'))

        receipt = build_payment_receipt(payment)
        s = receipt['summary']
        self.assertEqual(Decimal(s['prev_paid']), Decimal('550.00'))
        self.assertEqual(Decimal(s['current_paid']), Decimal('450.00'))
        self.assertEqual(Decimal(s['total_payable']), Decimal('2150.00'))
        self.assertEqual(Decimal(s['remaining_due']), Decimal('1150.00'))
        self.assertTrue(s['balanced'])
        self.assertEqual(len(receipt['previous_dues']), 1)
        self.assertEqual(receipt['previous_dues'][0]['due_after'], Decimal('0.00'))

    # TEST 3: exact payment -> due 0, advance 0
    def test_03_exact_payment_no_due_no_advance(self):
        self._cf('Bhadra', 550)
        inv = self._make_invoice([('Ashwin', 1600)])
        result = self._pay(2150, self._select(inv, 'Ashwin'))
        payment = result['payment']
        self.assertEqual(payment.advance, Decimal('0.00'))
        receipt = build_payment_receipt(payment)
        s = receipt['summary']
        self.assertEqual(Decimal(s['remaining_due']), Decimal('0.00'))
        self.assertEqual(Decimal(s['new_advance']), Decimal('0.00'))
        self.assertTrue(s['balanced'])

    # TEST 4: overpayment -> advance = received - payable
    def test_04_overpayment_creates_advance(self):
        self._cf('Bhadra', 550)
        inv = self._make_invoice([('Ashwin', 1600)])
        result = self._pay(2500, self._select(inv, 'Ashwin'))
        payment = result['payment']
        self.assertEqual(payment.advance, Decimal('350.00'))
        receipt = build_payment_receipt(payment)
        s = receipt['summary']
        self.assertEqual(Decimal(s['remaining_due']), Decimal('0.00'))
        self.assertEqual(Decimal(s['new_advance']), Decimal('350.00'))
        self.assertTrue(s['balanced'])
        adv = AdvancePayment.objects.get(payment=payment)
        self.assertEqual(adv.total_amount, Decimal('350.00'))
        self.assertEqual(adv.amount_used, Decimal('0.00'))

    # TEST 5: oldest-first across multiple previous dues
    def test_05_multi_due_oldest_first(self):
        self._cf('Baisakh', 500)
        self._cf('Jestha', 300)
        self._cf('Ashadh', 700)
        inv = self._make_invoice([('Shrawan', 1600)])
        result = self._pay(1000, self._select(inv, 'Shrawan'))
        payment = result['payment']
        self.assertEqual(result['carry_forward_settled'], Decimal('1000.00'))
        self.assertEqual(payment.advance, Decimal('0.00'))

        cfs = {c.month: c for c in CarryForwardDue.objects.filter(
            student=self.student, to_academic_year=self.year)}
        self.assertTrue(cfs['Baisakh'].is_fully_settled)
        self.assertTrue(cfs['Jestha'].is_fully_settled)
        self.assertEqual(cfs['Ashadh'].amount_settled, Decimal('200.00'))
        self.assertFalse(cfs['Ashadh'].is_fully_settled)
        item = InvoiceItem.objects.get(invoice=inv)
        self.assertEqual(item.amount_paid, Decimal('0.00'))

        receipt = build_payment_receipt(payment)
        self.assertTrue(receipt['summary']['balanced'])

    # TEST 6: class fee change does not rewrite old transactions/receipts
    def test_06_history_immutable_after_structure_change(self):
        inv = self._make_invoice([('Bhadra', 1600)])
        result = self._pay(1000, self._select(inv, 'Bhadra'))
        payment = result['payment']
        before = build_payment_receipt(payment)

        FeeStructure.objects.filter(
            class_room=self.room, fee_head=self.tuition,
            academic_year=self.year,
        ).update(amount=Decimal('1800.00'))

        item = InvoiceItem.objects.get(invoice=inv)
        self.assertEqual(item.amount, Decimal('1600.00'))
        after = build_payment_receipt(payment)
        self.assertEqual(after['current_items'][0]['gross'], Decimal('1600.00'))
        self.assertEqual(after['summary'], before['summary'])

    # TEST 7: receipt equations + amount in words from cash received
    def test_07_receipt_equations_and_words(self):
        self._cf('Bhadra', 550)
        inv = self._make_invoice([('Ashwin', 1600)])
        result = self._pay(1000, self._select(inv, 'Ashwin'),
                           discount=100, fine=50)
        payment = result['payment']
        receipt = build_payment_receipt(payment)
        s = receipt['summary']
        # total_payable = prev_before + current_net
        self.assertEqual(
            Decimal(s['total_payable']),
            Decimal(s['prev_due_before']) + Decimal(s['current_net']),
        )
        # cash + consumed == applied + new advance
        self.assertEqual(
            Decimal(s['cash_received']) + Decimal(s['advance_consumed']),
            Decimal(s['total_applied']) + Decimal(s['new_advance']),
        )
        self.assertTrue(s['balanced'])
        words = receipt['amount_in_words']
        self.assertIn('One Thousand', words)
        self.assertEqual(
            amount_in_words(205), 'NPR Two Hundred and Five Rupees Only')

    # Advance is consumed oldest-first, exactly once (no double offset)
    def test_08_advance_consumed_once(self):
        inv = self._make_invoice([('Bhadra', 1000)])
        first = self._pay(1200, self._select(inv, 'Bhadra'))
        self.assertEqual(first['payment'].advance, Decimal('200.00'))

        calc = FeeCalculationService(self.student, self.year, 'Bhadra').calculate()
        self.assertEqual(calc['advance']['balance'], Decimal('200.00'))
        # Bhadra is fully paid; only the 200 advance offsets (clamped at 0)
        self.assertEqual(calc['grand_due'], Decimal('0.00'))

        # Next payment: the 200 advance settles Ashwin first, then cash.
        inv2 = self._make_invoice([('Ashwin', 1000)])
        all_items = (
            self._select(inv, 'Bhadra') + self._select(inv2, 'Ashwin')
        )
        second = self._pay(800, all_items)
        payment2 = second['payment']
        self.assertEqual(second['advance_consumed'], Decimal('200.00'))
        self.assertEqual(payment2.advance, Decimal('0.00'))
        self.assertEqual(
            AdvanceUsage.objects.filter(payment=payment2).count(), 1)

        calc2 = FeeCalculationService(self.student, self.year, 'Ashwin').calculate()
        self.assertEqual(calc2['advance']['balance'], Decimal('0.00'))
        self.assertEqual(calc2['grand_due'], Decimal('0.00'))
        ashwin = InvoiceItem.objects.get(invoice=inv2)
        self.assertEqual(ashwin.amount_paid, Decimal('1000.00'))
        self.assertEqual(ashwin.balance, Decimal('0.00'))

        receipt = build_payment_receipt(payment2)
        s = receipt['summary']
        self.assertEqual(Decimal(s['advance_consumed']), Decimal('200.00'))
        self.assertEqual(Decimal(s['current_paid']), Decimal('1000.00'))
        self.assertTrue(s['balanced'])

    # Idempotent replay returns the same payment without duplicating
    def test_09_idempotency(self):
        inv = self._make_invoice([('Bhadra', 1000)])
        items = self._select(inv, 'Bhadra')
        first = self._pay(1000, items, idempotency_key='key-123')
        self.assertFalse(first['duplicate'])
        count = Payment.objects.count()
        second = self._pay(1000, items, idempotency_key='key-123')
        self.assertTrue(second['duplicate'])
        self.assertEqual(second['payment'].id, first['payment'].id)
        self.assertEqual(Payment.objects.count(), count)

    # Unknown invoice keys are rejected; nothing is saved
    def test_10_unknown_items_rejected(self):
        inv = self._make_invoice([('Bhadra', 1000)])
        payments_before = Payment.objects.count()
        with self.assertRaises(ValueError):
            self._pay(500, [{
                'invoice_id': inv.id + 9999,
                'fee_head_id': self.tuition.id,
                'month': 'Bhadra',
            }])
        self.assertEqual(Payment.objects.count(), payments_before)
        item = InvoiceItem.objects.get(invoice=inv)
        self.assertEqual(item.amount_paid, Decimal('0.00'))

    # Reversal restores advance consumption; blocked when advance was reused
    def test_11_reverse_with_consumed_advance(self):
        from apps.payments.services import reverse_payment
        inv = self._make_invoice([('Bhadra', 1000)])
        first = self._pay(1200, self._select(inv, 'Bhadra'))
        inv2 = self._make_invoice([('Ashwin', 1000)])
        second = self._pay(
            800, self._select(inv, 'Bhadra') + self._select(inv2, 'Ashwin'))

        # Reversing the FIRST payment now is blocked (its advance was used)
        with self.assertRaises(ValueError):
            reverse_payment(first['payment'], user=self.user)

        # Reverse the second payment: advance usage restored
        reverse_payment(second['payment'], user=self.user)
        adv = AdvancePayment.objects.get(payment=first['payment'])
        adv.refresh_from_db()
        self.assertEqual(adv.amount_used, Decimal('0.00'))
        self.assertFalse(
            AdvanceUsage.objects.filter(payment=second['payment']).exists())

    # API: unknown items -> 400; idempotent record -> same payment_no
    def test_12_api_validation_and_idempotency(self):
        inv = self._make_invoice([('Bhadra', 1000)])

        bad = self.client.post('/api/payments/record/', {
            'student_id': self.student.id,
            'academic_year_id': self.year.id,
            'date': '2026-08-10',
            'amount': '500.00',
            'payment_mode': 'cash',
            'invoice_items': [{
                'invoice_id': inv.id + 9999,
                'fee_head_id': self.tuition.id,
                'month': 'Bhadra',
            }],
        }, format='json')
        self.assertEqual(bad.status_code, 400)

        payload = {
            'student_id': self.student.id,
            'academic_year_id': self.year.id,
            'date': '2026-08-10',
            'amount': '1000.00',
            'payment_mode': 'cash',
            'idempotency_key': 'api-key-1',
            'invoice_items': self._select(inv, 'Bhadra'),
        }
        r1 = self.client.post('/api/payments/record/', payload, format='json')
        self.assertEqual(r1.status_code, 201, r1.content)
        self.assertIn('receipt', r1.json())
        self.assertTrue(r1.json()['receipt']['summary']['balanced'])
        r2 = self.client.post('/api/payments/record/', payload, format='json')
        self.assertEqual(r2.status_code, 201, r2.content)
        self.assertTrue(r2.json()['duplicate'])
        self.assertEqual(r2.json()['payment_no'], r1.json()['payment_no'])

        rid = r1.json()['id']
        rr = self.client.get(f'/api/payments/{rid}/receipt/')
        self.assertEqual(rr.status_code, 200)
        self.assertEqual(rr.json()['payment_no'], r1.json()['payment_no'])

    # Generate reports skipped charges (already billed / zero amount) so the
    # fee screen can resolve selections instead of failing vaguely.
    def test_13_generate_reports_skipped(self):
        inv = self._make_invoice([('Bhadra', 1000)])
        resp = self.client.post('/api/fees/invoices/generate/', {
            'student_ids': [self.student.id],
            'academic_year': self.year.id,
            'fee_head_ids': [self.tuition.id],
            'months': ['Bhadra', 'Ashwin'],
            'issue_date': '2026-08-10',
            'due_date': '2026-08-30',
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        data = resp.json()
        # Ashwin is new; Bhadra already billed -> reported, not duplicated
        created_months = [
            it['month'] for iv in data['invoices'] for it in iv['items']
        ]
        self.assertIn('Ashwin', created_months)
        self.assertNotIn('Bhadra', created_months)
        skipped = {
            (s['fee_head_id'], s['month']): s['reason']
            for s in data.get('skipped', [])
        }
        self.assertEqual(
            skipped.get((self.tuition.id, 'Bhadra')), 'already_billed')
        # No duplicate Bhadra charge was created
        self.assertEqual(
            InvoiceItem.objects.filter(
                invoice__student=self.student,
                invoice__academic_year=self.year,
                fee_head=self.tuition, month='Bhadra',
            ).count(), 1)

    # Monthly-type heads (e.g. computer_lab) bill every requested month,
    # matching the fee-calculation projection (regression: only Baisakh
    # was billed, collect screen dues could never become bills).
    def test_14_monthly_type_heads_bill_all_months(self):
        lab = FeeHead.objects.create(
            name='Computer Lab', code='LABS', condition='computer_lab',
            frequency='monthly',
            collection_months='Baisakh,Jestha,Ashadh,Shrawan,Bhadra,Ashwin',
        )
        FeeStructure.objects.create(
            class_room=self.room, fee_head=lab,
            academic_year=self.year, amount=Decimal('20.00'),
        )
        resp = self.client.post('/api/fees/invoices/generate/', {
            'student_ids': [self.student.id],
            'academic_year': self.year.id,
            'fee_head_ids': [lab.id],
            'months': ['Jestha', 'Ashadh', 'Shrawan', 'Bhadra', 'Ashwin'],
            'issue_date': '2026-08-10',
            'due_date': '2026-08-30',
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        created = [
            it['month'] for iv in resp.json()['invoices'] for it in iv['items']
        ]
        for m in ['Jestha', 'Ashadh', 'Shrawan', 'Bhadra', 'Ashwin']:
            self.assertIn(m, created)
        # ... and the full payment cycle works on those bills
        result = process_payment(
            student=self.student, academic_year=self.year,
            amount=Decimal('100.00'), payment_mode='cash',
            date='2026-08-10', date_bs='2083-04-25',
            invoice_items=[
                {'invoice_id': iv['id'], 'fee_head_id': lab.id, 'month': m}
                for iv in Invoice.objects.filter(
                    student=self.student, academic_year=self.year,
                    items__fee_head=lab,
                ).values('id').distinct()
                for m in InvoiceItem.objects.filter(
                    invoice_id=iv['id'], fee_head=lab,
                ).values_list('month', flat=True)
            ],
        )
        self.assertEqual(result['payment'].advance, Decimal('0.00'))
        receipt = build_payment_receipt(result['payment'])
        self.assertTrue(receipt['summary']['balanced'])
        self.assertEqual(
            Decimal(receipt['summary']['remaining_due']), Decimal('0.00'))
