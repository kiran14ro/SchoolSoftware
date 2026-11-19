from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.fees.models import FeeHead, Invoice, InvoiceItem, StudentLedger, Refund
from apps.payments.models import Payment, PaymentItem
from apps.students.models import AcademicYear, ClassRoom, Student

User = get_user_model()


class RefundTests(TestCase):

    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            username='refundadmin', password='testpass123', role='ADMIN'
        )
        self.client.force_authenticate(self.user)

        self.year = AcademicYear.objects.create(
            name='2083/2084',
            start_date='2026-04-14',
            end_date='2027-04-13',
            is_current=True,
        )
        self.class_room = ClassRoom.objects.create(name='Nursery', order=2)
        self.student = Student.objects.create(
            admission_no='R100',
            first_name='Refund',
            last_name='Student',
            current_class=self.class_room,
            is_active=True,
        )
        self.fee_head = FeeHead.objects.create(name='Tuition', code='TUI')
        self.invoice = Invoice.objects.create(
            student=self.student,
            academic_year=self.year,
            invoice_no='INV-000001',
            issue_date='2026-04-14',
            due_date='2026-04-30',
            amount_paid=Decimal('500.00'),
            status='partial',
        )
        self.item1 = InvoiceItem.objects.create(
            invoice=self.invoice,
            fee_head=self.fee_head,
            amount=Decimal('1000.00'),
            amount_paid=Decimal('300.00'),
            month='Baisakh',
        )
        self.item2 = InvoiceItem.objects.create(
            invoice=self.invoice,
            fee_head=self.fee_head,
            amount=Decimal('1000.00'),
            amount_paid=Decimal('200.00'),
            month='Jestha',
        )

    def test_refund_reduces_amount_paid(self):
        resp = self.client.post(
            f'/api/fees/invoices/{self.invoice.id}/add_refund/',
            {
                'invoice': self.invoice.id,
                'amount': '200.00',
                'reason': 'Overpayment correction',
                'date': '2026-05-01',
            },
            format='json',
        )
        self.assertEqual(resp.status_code, 200, resp.content)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_paid, Decimal('300.00'))
        self.assertEqual(self.invoice.status, 'partial')

        self.item1.refresh_from_db()
        self.item2.refresh_from_db()
        # FIFO deduction: first item absorbs the refund
        self.assertEqual(self.item1.amount_paid, Decimal('100.00'))
        self.assertEqual(self.item2.amount_paid, Decimal('200.00'))

    def test_refund_more_than_paid_is_rejected(self):
        resp = self.client.post(
            f'/api/fees/invoices/{self.invoice.id}/add_refund/',
            {
                'invoice': self.invoice.id,
                'amount': '600.00',
                'reason': 'Too much',
                'date': '2026-05-01',
            },
            format='json',
        )
        self.assertEqual(resp.status_code, 400)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_paid, Decimal('500.00'))

    def test_full_refund_sets_invoice_unpaid(self):
        resp = self.client.post(
            f'/api/fees/invoices/{self.invoice.id}/add_refund/',
            {
                'invoice': self.invoice.id,
                'amount': '500.00',
                'reason': 'Full refund',
                'date': '2026-05-01',
            },
            format='json',
        )
        self.assertEqual(resp.status_code, 200, resp.content)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_paid, Decimal('0.00'))
        self.assertEqual(self.invoice.status, 'unpaid')

    def _post_refund(self, amount, **extra):
        payload = {
            'invoice': self.invoice.id,
            'amount': amount,
            'reason': 'Overpayment correction',
            'date': '2026-05-01',
        }
        payload.update(extra)
        return self.client.post(
            f'/api/fees/invoices/{self.invoice.id}/add_refund/',
            payload,
            format='json',
        )

    def test_refund_returns_reference_and_appends_ledger(self):
        resp = self._post_refund('200.00')
        self.assertEqual(resp.status_code, 200, resp.content)
        body = resp.json()
        self.assertTrue(body['refund_no'].startswith('REFUND-'))
        self.assertEqual(body['status'], 'partial')
        ledger = StudentLedger.objects.filter(student=self.student).last()
        self.assertIsNotNone(ledger)
        self.assertEqual(ledger.transaction_type, 'refund')
        self.assertEqual(ledger.debit, Decimal('200.00'))
        self.assertEqual(ledger.ref_no, body['refund_no'])

    def test_refund_attributed_to_original_payment(self):
        payment = Payment.objects.create(
            payment_no='PAY-000001',
            student=self.student,
            academic_year=self.year,
            date='2026-04-20',
            amount=Decimal('500.00'),
            payment_mode='cash',
        )
        PaymentItem.objects.create(
            payment=payment, invoice=self.invoice,
            fee_head=self.fee_head,
            amount=Decimal('500.00'),
        )
        resp = self._post_refund('200.00', payment_id=payment.id)
        self.assertEqual(resp.status_code, 200, resp.content)
        self.assertEqual(payment.refund_payment_items.count(), 1)
        self.assertEqual(
            payment.refund_payment_items.first().amount, Decimal('200.00')
        )

    def test_zero_and_negative_amounts_rejected(self):
        resp = self._post_refund('0.00')
        self.assertEqual(resp.status_code, 400)
        resp = self._post_refund('-5.00')
        self.assertEqual(resp.status_code, 400)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_paid, Decimal('500.00'))

    def test_sequential_partial_refunds_and_over_refund(self):
        resp = self._post_refund('200.00')
        self.assertEqual(resp.status_code, 200, resp.content)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_paid, Decimal('300.00'))

        resp = self._post_refund('300.00')
        self.assertEqual(resp.status_code, 200, resp.content)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_paid, Decimal('0.00'))
        self.assertEqual(self.invoice.status, 'unpaid')

        resp = self._post_refund('10.00')
        self.assertEqual(resp.status_code, 400)

    def test_fee_head_restricted_refund(self):
        other_head = FeeHead.objects.create(name='Transport', code='TRN')
        resp = self._post_refund('200.00', fee_head_id=other_head.id)
        self.assertEqual(resp.status_code, 400)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_paid, Decimal('500.00'))

        resp = self._post_refund('200.00', fee_head_id=self.fee_head.id)
        self.assertEqual(resp.status_code, 200, resp.content)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_paid, Decimal('300.00'))

    def test_other_session_refund_rejected(self):
        other_year = AcademicYear.objects.create(
            name='2082/2083',
            start_date='2025-04-14',
            end_date='2026-04-13',
            is_current=False,
        )
        invoice = Invoice.objects.create(
            student=self.student,
            academic_year=other_year,
            invoice_no='INV-000002',
            issue_date='2025-04-14',
            due_date='2025-04-30',
            amount_paid=Decimal('100.00'),
            status='partial',
        )
        InvoiceItem.objects.create(
            invoice=invoice,
            fee_head=self.fee_head,
            amount=Decimal('100.00'),
            amount_paid=Decimal('100.00'),
            month='Baisakh',
        )
        resp = self.client.post(
            f'/api/fees/invoices/{invoice.id}/add_refund/',
            {
                'invoice': invoice.id,
                'amount': '50.00',
                'reason': 'Cross session',
                'date': '2026-05-01',
            },
            format='json',
        )
        self.assertEqual(resp.status_code, 404)
        invoice.refresh_from_db()
        self.assertEqual(invoice.amount_paid, Decimal('100.00'))
        self.assertEqual(Refund.objects.filter(invoice=invoice).count(), 0)

    def test_other_session_refund_via_refunds_endpoint_rejected(self):
        other_year = AcademicYear.objects.create(
            name='2082/2083',
            start_date='2025-04-14',
            end_date='2026-04-13',
            is_current=False,
        )
        invoice = Invoice.objects.create(
            student=self.student,
            academic_year=other_year,
            invoice_no='INV-000003',
            issue_date='2025-04-14',
            due_date='2025-04-30',
            amount_paid=Decimal('100.00'),
            status='partial',
        )
        InvoiceItem.objects.create(
            invoice=invoice,
            fee_head=self.fee_head,
            amount=Decimal('100.00'),
            amount_paid=Decimal('100.00'),
            month='Baisakh',
        )
        resp = self.client.post(
            '/api/fees/refunds/',
            {
                'invoice': invoice.id,
                'amount': '50.00',
                'reason': 'Cross session',
                'date': '2026-05-01',
            },
            format='json',
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn('different academic session', str(resp.content))
        self.assertEqual(Refund.objects.filter(invoice=invoice).count(), 0)
