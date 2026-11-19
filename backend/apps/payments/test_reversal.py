from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.fees.models import CarryForwardDue, FeeHead, Invoice, InvoiceItem
from apps.payments.models import Payment, PaymentCarryForwardSettlement
from apps.school.models import SchoolProfile
from apps.students.models import AcademicYear, ClassRoom, Student

User = get_user_model()


class PaymentReversalTests(TestCase):

    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            username='paymentadmin', password='testpass123', role='ADMIN'
        )
        self.client.force_authenticate(self.user)

        SchoolProfile.objects.create(name='Test School', carry_forward_dues=True)

        self.prev_year = AcademicYear.objects.create(
            name='2082/2083',
            start_date='2025-04-14',
            end_date='2026-04-13',
            is_current=False,
        )
        self.curr_year = AcademicYear.objects.create(
            name='2083/2084',
            start_date='2026-04-14',
            end_date='2027-04-13',
            is_current=True,
        )
        self.class_room = ClassRoom.objects.create(name='Nursery', order=2)
        self.student = Student.objects.create(
            admission_no='R200',
            first_name='Carry',
            last_name='Forward',
            current_class=self.class_room,
            is_active=True,
        )
        self.fee_head = FeeHead.objects.create(name='Tuition', code='TUI')
        self.cf_due = CarryForwardDue.objects.create(
            student=self.student,
            from_academic_year=self.prev_year,
            to_academic_year=self.curr_year,
            fee_head=self.fee_head,
            fee_head_name='Tuition',
            original_amount=Decimal('1000.00'),
            paid_amount=Decimal('0.00'),
            due_amount=Decimal('1000.00'),
            amount_settled=Decimal('0.00'),
            is_fully_settled=False,
        )

    def _record(self, amount):
        return self.client.post(
            '/api/payments/record/',
            {
                'student_id': self.student.id,
                'academic_year_id': self.curr_year.id,
                'date': '2026-05-01',
                'date_bs': '2083-01-17',
                'amount': amount,
                'payment_mode': 'cash',
                'invoice_items': [],
            },
            format='json',
        )

    def test_delete_payment_reverses_partial_cf_settlement(self):
        resp = self._record('400.00')
        self.assertEqual(resp.status_code, 201, resp.content)

        payment = Payment.objects.get(payment_no=resp.json()['payment_no'])
        self.cf_due.refresh_from_db()
        self.assertEqual(self.cf_due.amount_settled, Decimal('400.00'))
        self.assertFalse(self.cf_due.is_fully_settled)
        self.assertEqual(PaymentCarryForwardSettlement.objects.filter(payment=payment).count(), 1)

        resp = self.client.post(f'/api/payments/{payment.id}/reverse/')
        self.assertEqual(resp.status_code, 200, resp.content)

        self.cf_due.refresh_from_db()
        self.assertEqual(self.cf_due.amount_settled, Decimal('0.00'))
        self.assertFalse(self.cf_due.is_fully_settled)
        # Snapshot rows are retained so the reversed receipt can be reprinted
        # with its exact numbers; only the live balances are rolled back.
        self.assertEqual(PaymentCarryForwardSettlement.objects.filter(payment=payment).count(), 1)
        receipt = self.client.get(f'/api/payments/{payment.id}/receipt/').json()
        self.assertEqual(len(receipt['previous_dues']), 1)
        self.assertEqual(receipt['previous_dues'][0]['paid_now'], Decimal('400.00'))
        self.assertTrue(receipt['summary']['balanced'])

    def test_delete_second_payment_reverses_exact_amount_not_whole_due(self):
        self._record('400.00')
        resp = self._record('600.00')
        self.assertEqual(resp.status_code, 201, resp.content)

        self.cf_due.refresh_from_db()
        self.assertEqual(self.cf_due.amount_settled, Decimal('1000.00'))
        self.assertTrue(self.cf_due.is_fully_settled)

        second = Payment.objects.order_by('id').last()
        resp = self.client.post(f'/api/payments/{second.id}/reverse/')
        self.assertEqual(resp.status_code, 200, resp.content)

        self.cf_due.refresh_from_db()
        self.assertEqual(self.cf_due.amount_settled, Decimal('400.00'))
        self.assertFalse(self.cf_due.is_fully_settled)

    def test_reversed_receipt_keeps_itemized_snapshots(self):
        # A reversed payment must still reprint its full itemized receipt
        # with the exact numbers of the original transaction.
        from apps.payments.models import PaymentItem

        self.cf_due.amount_settled = Decimal('1000.00')
        self.cf_due.is_fully_settled = True
        self.cf_due.save()

        invoice = Invoice.objects.create(
            student=self.student,
            academic_year=self.curr_year,
            invoice_no='INV-R400',
            issue_date='2026-04-14',
            due_date='2026-04-30',
            amount_paid=Decimal('0.00'),
            status='unpaid',
        )
        InvoiceItem.objects.create(
            invoice=invoice,
            fee_head=self.fee_head,
            amount=Decimal('1000.00'),
            amount_paid=Decimal('0.00'),
            month='Baisakh',
        )

        resp = self.client.post(
            '/api/payments/record/',
            {
                'student_id': self.student.id,
                'academic_year_id': self.curr_year.id,
                'date': '2026-05-01',
                'date_bs': '2083-01-17',
                'amount': '400.00',
                'payment_mode': 'cash',
                'invoice_items': [{
                    'invoice_id': invoice.id,
                    'fee_head_id': self.fee_head.id,
                    'month': 'Baisakh',
                }],
            },
            format='json',
        )
        self.assertEqual(resp.status_code, 201, resp.content)

        payment = Payment.objects.get(payment_no=resp.json()['payment_no'])
        self.assertTrue(PaymentItem.objects.filter(payment=payment).exists())

        resp = self.client.post(f'/api/payments/{payment.id}/reverse/')
        self.assertEqual(resp.status_code, 200, resp.content)

        # Snapshot rows survive reversal so reprints are not empty.
        self.assertTrue(PaymentItem.objects.filter(payment=payment).exists())
        receipt = self.client.get(f'/api/payments/{payment.id}/receipt/').json()
        self.assertGreaterEqual(len(receipt['current_items']), 1)
        self.assertEqual(receipt['current_items'][0]['paid_now'], Decimal('400.00'))
        self.assertEqual(receipt['summary']['current_paid'], '400.00')
        self.assertTrue(receipt['summary']['balanced'])

        # Live balances are still fully rolled back.
        invoice.refresh_from_db()
        self.assertEqual(invoice.amount_paid, Decimal('0.00'))
        self.assertEqual(invoice.status, 'unpaid')

    def test_delete_payment_restores_invoice_and_items(self):
        self.cf_due.amount_settled = Decimal('1000.00')
        self.cf_due.is_fully_settled = True
        self.cf_due.save()

        invoice = Invoice.objects.create(
            student=self.student,
            academic_year=self.curr_year,
            invoice_no='INV-000100',
            issue_date='2026-04-14',
            due_date='2026-04-30',
            amount_paid=Decimal('0.00'),
            status='unpaid',
        )
        InvoiceItem.objects.create(
            invoice=invoice,
            fee_head=self.fee_head,
            amount=Decimal('1000.00'),
            amount_paid=Decimal('0.00'),
            month='Baisakh',
        )

        resp = self.client.post(
            '/api/payments/record/',
            {
                'student_id': self.student.id,
                'academic_year_id': self.curr_year.id,
                'date': '2026-05-01',
                'date_bs': '2083-01-17',
                'amount': '400.00',
                'payment_mode': 'cash',
                'invoice_items': [{
                    'invoice_id': invoice.id,
                    'fee_head_id': self.fee_head.id,
                    'month': 'Baisakh',
                }],
            },
            format='json',
        )
        self.assertEqual(resp.status_code, 201, resp.content)

        invoice.refresh_from_db()
        self.assertEqual(invoice.amount_paid, Decimal('400.00'))
        self.assertEqual(invoice.status, 'partial')

        payment = Payment.objects.get(payment_no=resp.json()['payment_no'])
        resp = self.client.post(f'/api/payments/{payment.id}/reverse/')
        self.assertEqual(resp.status_code, 200, resp.content)

        invoice.refresh_from_db()
        self.assertEqual(invoice.amount_paid, Decimal('0.00'))
        self.assertEqual(invoice.status, 'unpaid')

        item = InvoiceItem.objects.get(invoice=invoice, fee_head=self.fee_head, month='Baisakh')
        self.assertEqual(item.amount_paid, Decimal('0.00'))

    def test_reverse_payment_deletes_its_refunds(self):
        from apps.fees.models import Refund, RefundPaymentItem
        self.cf_due.amount_settled = Decimal('1000.00')
        self.cf_due.is_fully_settled = True
        self.cf_due.save()
        invoice = Invoice.objects.create(
            student=self.student,
            academic_year=self.curr_year,
            invoice_no='INV-000200',
            issue_date='2026-04-14',
            due_date='2026-04-30',
            amount_paid=Decimal('0.00'),
            status='unpaid',
        )
        InvoiceItem.objects.create(
            invoice=invoice,
            fee_head=self.fee_head,
            amount=Decimal('1000.00'),
            amount_paid=Decimal('0.00'),
            month='Baisakh',
        )
        resp = self.client.post(
            '/api/payments/record/',
            {
                'student_id': self.student.id,
                'academic_year_id': self.curr_year.id,
                'date': '2026-05-01',
                'date_bs': '2083-01-18',
                'amount': '400.00',
                'payment_mode': 'cash',
                'invoice_items': [{
                    'invoice_id': invoice.id,
                    'fee_head_id': self.fee_head.id,
                    'month': 'Baisakh',
                }],
            },
            format='json',
        )
        self.assertEqual(resp.status_code, 201, resp.content)
        payment = Payment.objects.get(payment_no=resp.json()['payment_no'])

        # refund 100 drawn from this payment
        resp = self.client.post(
            f'/api/fees/invoices/{invoice.id}/add_refund/',
            {
                'amount': '100.00', 'reason': 'test refund',
                'refund_mode': 'Cash', 'date': '2026-05-02',
                'date_bs': '2083-01-19', 'payment': payment.id,
            },
            format='json',
        )
        self.assertEqual(resp.status_code, 200, resp.content)
        refund_id = resp.json()['id']
        invoice.refresh_from_db()
        self.assertEqual(invoice.amount_paid, Decimal('300.00'))

        # reverse the payment -> its refund must be deleted too
        resp = self.client.post(f'/api/payments/{payment.id}/reverse/')
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(resp.json().get('refunds_deleted'), 1)
        self.assertFalse(Refund.objects.filter(pk=refund_id).exists())
        self.assertFalse(RefundPaymentItem.objects.filter(refund_id=refund_id).exists())
        invoice.refresh_from_db()
        self.assertEqual(invoice.amount_paid, Decimal('0.00'))
        self.assertEqual(invoice.status, 'unpaid')

    def test_reverse_keeps_refunds_shared_with_other_payments(self):
        from apps.fees.models import Refund, RefundPaymentItem
        self.cf_due.amount_settled = Decimal('1000.00')
        self.cf_due.is_fully_settled = True
        self.cf_due.save()
        invoice = Invoice.objects.create(
            student=self.student,
            academic_year=self.curr_year,
            invoice_no='INV-000300',
            issue_date='2026-04-14',
            due_date='2026-04-30',
            amount_paid=Decimal('0.00'),
            status='unpaid',
        )
        InvoiceItem.objects.create(
            invoice=invoice,
            fee_head=self.fee_head,
            amount=Decimal('1000.00'),
            amount_paid=Decimal('0.00'),
            month='Baisakh',
        )
        payload = {
            'student_id': self.student.id,
            'academic_year_id': self.curr_year.id,
            'date': '2026-05-01',
            'date_bs': '2083-01-18',
            'amount': '400.00',
            'payment_mode': 'cash',
            'invoice_items': [{
                'invoice_id': invoice.id,
                'fee_head_id': self.fee_head.id,
                'month': 'Baisakh',
            }],
        }
        p1 = Payment.objects.get(
            payment_no=self.client.post('/api/payments/record/', payload, format='json').json()['payment_no'])
        p2 = Payment.objects.get(
            payment_no=self.client.post('/api/payments/record/', payload, format='json').json()['payment_no'])

        # refund spanning both payments (attributed FIFO: p1 first)
        resp = self.client.post(
            f'/api/fees/invoices/{invoice.id}/add_refund/',
            {
                'amount': '500.00', 'reason': 'shared refund',
                'refund_mode': 'Cash', 'date': '2026-05-02',
                'date_bs': '2083-01-19', 'payment': p1.id,
            },
            format='json',
        )
        self.assertEqual(resp.status_code, 200, resp.content)
        refund_id = resp.json()['id']
        self.assertEqual(
            RefundPaymentItem.objects.filter(refund_id=refund_id).count(), 2)

        # reversing p1 must NOT delete the shared refund
        resp = self.client.post(f'/api/payments/{p1.id}/reverse/')
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(resp.json().get('refunds_deleted'), 0)
        self.assertTrue(Refund.objects.filter(pk=refund_id).exists())


class ReverseRemovesFineAndDiscountTests(TestCase):
    """Reversing/deleting a payment must remove the FULL fine and discount
    that payment added to the invoice lines — not just the cash-covered
    portion. Otherwise residue sticks on the bill forever."""

    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            username='fineadmin', password='testpass123', role='ADMIN'
        )
        self.client.force_authenticate(self.user)

        SchoolProfile.objects.create(name='Test School', carry_forward_dues=True)

        self.curr_year = AcademicYear.objects.create(
            name='2083/2084',
            start_date='2026-04-14',
            end_date='2027-04-13',
            is_current=True,
        )
        self.class_room = ClassRoom.objects.create(name='One', order=4)
        self.student = Student.objects.create(
            admission_no='F100',
            first_name='Fine',
            last_name='Test',
            current_class=self.class_room,
            is_active=True,
        )
        self.tuition = FeeHead.objects.create(
            name='Tuition', code='TUI2', condition='monthly')
        self.library = FeeHead.objects.create(
            name='Library', code='LIB2', condition='library')
        self.invoice = Invoice.objects.create(
            student=self.student,
            academic_year=self.curr_year,
            invoice_no='INV-F100',
            issue_date='2026-04-14',
            due_date='2026-04-30',
            amount_paid=Decimal('0.00'),
            status='unpaid',
        )
        self.tuition_item = InvoiceItem.objects.create(
            invoice=self.invoice,
            fee_head=self.tuition,
            amount=Decimal('100.00'),
            amount_paid=Decimal('0.00'),
            month='Baisakh',
        )
        self.library_item = InvoiceItem.objects.create(
            invoice=self.invoice,
            fee_head=self.library,
            amount=Decimal('50.00'),
            amount_paid=Decimal('0.00'),
            month='Baisakh',
        )

    def _record(self, amount, discount='0', fine='0'):
        return self.client.post(
            '/api/payments/record/',
            {
                'student_id': self.student.id,
                'academic_year_id': self.curr_year.id,
                'date': '2026-05-01',
                'date_bs': '2083-01-17',
                'amount': amount,
                'payment_mode': 'cash',
                'discount': discount,
                'fine': fine,
                'invoice_items': [
                    {'invoice_id': self.invoice.id,
                     'fee_head_id': self.tuition.id, 'month': 'Baisakh'},
                    {'invoice_id': self.invoice.id,
                     'fee_head_id': self.library.id, 'month': 'Baisakh'},
                ],
            },
            format='json',
        )

    def _items(self):
        self.tuition_item.refresh_from_db()
        self.library_item.refresh_from_db()
        return self.tuition_item, self.library_item

    def test_reverse_partial_payment_removes_full_fine_and_discount(self):
        # Partial cash: library (non-monthly) is paid first, tuition last,
        # so only part of the Rs 100 fine is covered by cash.
        resp = self._record('60.00', discount='20.00', fine='100.00')
        self.assertEqual(resp.status_code, 201, resp.content)

        tuition, library = self._items()
        # Full fine sits on the tuition line even though cash covered less.
        self.assertEqual(tuition.fine, Decimal('100.00'))
        self.assertGreater(tuition.discount, Decimal('0.00'))
        self.assertGreater(library.discount, Decimal('0.00'))

        payment = Payment.objects.get(payment_no=resp.json()['payment_no'])
        resp = self.client.post(f'/api/payments/{payment.id}/reverse/')
        self.assertEqual(resp.status_code, 200, resp.content)

        tuition, library = self._items()
        self.assertEqual(tuition.fine, Decimal('0.00'))
        self.assertEqual(tuition.discount, Decimal('0.00'))
        self.assertEqual(tuition.amount_paid, Decimal('0.00'))
        self.assertEqual(library.discount, Decimal('0.00'))
        self.assertEqual(library.amount_paid, Decimal('0.00'))

    def test_reverse_removes_fine_when_fine_line_got_zero_cash(self):
        # Tiny cash never reaches tuition (paid last) — the whole fine is
        # uncovered. Reversal must still remove all of it.
        resp = self._record('10.00', fine='100.00')
        self.assertEqual(resp.status_code, 201, resp.content)

        tuition, _ = self._items()
        self.assertEqual(tuition.fine, Decimal('100.00'))
        self.assertEqual(tuition.amount_paid, Decimal('0.00'))

        payment = Payment.objects.get(payment_no=resp.json()['payment_no'])
        # The fine line leaves a zero-application trail row for reversal.
        self.assertTrue(
            payment.items.filter(
                fee_head=self.tuition, month='Baisakh').exists())

        resp = self.client.post(f'/api/payments/{payment.id}/reverse/')
        self.assertEqual(resp.status_code, 200, resp.content)

        tuition, library = self._items()
        self.assertEqual(tuition.fine, Decimal('0.00'))
        self.assertEqual(tuition.amount_paid, Decimal('0.00'))
        self.assertEqual(library.amount_paid, Decimal('0.00'))

    def test_receipt_exposes_full_fine_added(self):
        from apps.payments.services import build_payment_receipt
        # Partial cash: only part of the Rs 100 fine is covered.
        resp = self._record('60.00', discount='20.00', fine='100.00')
        self.assertEqual(resp.status_code, 201, resp.content)
        payment = Payment.objects.get(payment_no=resp.json()['payment_no'])

        receipt = build_payment_receipt(payment)
        tuition_rows = [r for r in receipt['current_items']
                        if r['fee_head'] == 'Tuition']
        self.assertEqual(len(tuition_rows), 1)
        # Full fine charged is exposed separately from the covered portion.
        self.assertEqual(tuition_rows[0]['fine_added'], Decimal('100.00'))
        self.assertEqual(receipt['summary']['fine'], '100.00')
        self.assertTrue(receipt['summary']['balanced'])
