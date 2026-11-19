"""Reset-financials endpoint: wipes class+year financial data, keeps structures."""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.fees.models import (
    FeeHead, FeeStructure, Invoice, InvoiceItem, Refund,
)
from apps.payments.models import Payment
from apps.school.models import SchoolProfile
from apps.students.models import AcademicYear, ClassRoom, Student

User = get_user_model()


class ResetFinancialsTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            username='resetadmin', password='x', role='ADMIN')
        self.client.force_authenticate(self.user)
        SchoolProfile.objects.create(name='Test School', carry_forward_dues=True)
        self.year = AcademicYear.objects.create(
            name='2083/2084', start_date='2026-04-14',
            end_date='2027-04-13', is_current=True)
        self.room = ClassRoom.objects.create(name='PGX', order=1)
        self.student = Student.objects.create(
            admission_no='RX1', first_name='Rhea', current_class=self.room)
        self.head = FeeHead.objects.create(name='Tuition', code='TUI')
        FeeStructure.objects.create(
            class_room=self.room, fee_head=self.head,
            academic_year=self.year, amount=Decimal('1500.00'))
        self.invoice = Invoice.objects.create(
            student=self.student, academic_year=self.year,
            invoice_no='INV-R1', issue_date='2026-04-14',
            due_date='2026-04-30', amount_paid=Decimal('0.00'), status='unpaid')
        InvoiceItem.objects.create(
            invoice=self.invoice, fee_head=self.head,
            amount=Decimal('1500.00'), amount_paid=Decimal('0.00'),
            month='Baisakh')

    def _pay_and_refund(self):
        resp = self.client.post('/api/payments/record/', {
            'student_id': self.student.id, 'academic_year_id': self.year.id,
            'date': '2026-05-01', 'date_bs': '2083-01-18',
            'amount': '400.00', 'payment_mode': 'cash',
            'invoice_items': [{
                'invoice_id': self.invoice.id, 'fee_head_id': self.head.id,
                'month': 'Baisakh'}],
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        payment = Payment.objects.get(payment_no=resp.json()['payment_no'])
        resp = self.client.post(
            f'/api/fees/invoices/{self.invoice.id}/add_refund/', {
                'amount': '100.00', 'reason': 't', 'refund_mode': 'Cash',
                'date': '2026-05-02', 'date_bs': '2083-01-19',
                'payment': payment.id},
            format='json')
        self.assertEqual(resp.status_code, 200, resp.content)
        return payment

    def test_dry_run_counts_without_deleting(self):
        self._pay_and_refund()
        r = self.client.post('/api/fees/structure/reset-financials/', {
            'class_room': self.room.id, 'academic_year': self.year.id,
            'dry_run': True}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertTrue(r.data['dry_run'])
        self.assertEqual(r.data['invoices'], 1)
        self.assertEqual(r.data['payments'], 1)
        self.assertEqual(r.data['refunds'], 1)
        # nothing deleted
        self.assertEqual(Invoice.objects.count(), 1)
        self.assertEqual(Refund.objects.count(), 1)

    def test_reset_deletes_everything_but_structures(self):
        self._pay_and_refund()
        r = self.client.post('/api/fees/structure/reset-financials/', {
            'class_room': self.room.id, 'academic_year': self.year.id},
            format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data['invoices'], 1)
        self.assertEqual(r.data['refunds'], 1)
        self.assertEqual(Invoice.objects.count(), 0)
        self.assertEqual(InvoiceItem.objects.count(), 0)
        self.assertEqual(Payment.objects.count(), 0)
        self.assertEqual(Refund.objects.count(), 0)
        # structures survive
        self.assertEqual(FeeStructure.objects.count(), 1)

    def test_delete_refund_restores_invoice(self):
        payment = self._pay_and_refund()
        inv_id = self.invoice.id
        refund = Refund.objects.get(invoice_id=inv_id)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_paid, Decimal('300.00'))
        r = self.client.delete(f'/api/fees/refunds/{refund.id}/')
        self.assertEqual(r.status_code, 204, r.content)
        self.assertFalse(Refund.objects.filter(pk=refund.pk).exists())
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_paid, Decimal('400.00'))
        # payment itself untouched
        self.assertTrue(Payment.objects.filter(pk=payment.pk).exists())

    def test_reset_requires_ids_and_manage_role(self):
        r = self.client.post('/api/fees/structure/reset-financials/', {},
                             format='json')
        self.assertEqual(r.status_code, 400)
        u = User.objects.create_user(username='teacher1', password='x', role='TEACHER')
        c2 = APIClient()
        c2.force_authenticate(u)
        r = c2.post('/api/fees/structure/reset-financials/', {
            'class_room': self.room.id, 'academic_year': self.year.id},
            format='json')
        self.assertEqual(r.status_code, 403)

    def test_recalculate_fixes_orphan_paid(self):
        self._pay_and_refund()
        inv_id = self.invoice.id
        # simulate out-of-band delete: payment row vanishes, paid stays
        from apps.payments.models import Payment
        Payment.objects.all().delete()
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_paid, Decimal('300.00'))
        r = self.client.post('/api/fees/invoices/recalculate/', {
            'invoice_ids': [inv_id], 'dry_run': True}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['invoices'][0]['after_paid'], '0.00')
        self.assertEqual(Invoice.objects.get(pk=inv_id).amount_paid,
                         Decimal('300.00'))
        r = self.client.post('/api/fees/invoices/recalculate/', {
            'invoice_ids': [inv_id]}, format='json')
        self.assertEqual(r.status_code, 200)
        inv = Invoice.objects.get(pk=inv_id)
        self.assertEqual(inv.amount_paid, Decimal('0.00'))
        self.assertEqual(inv.status, 'unpaid')
