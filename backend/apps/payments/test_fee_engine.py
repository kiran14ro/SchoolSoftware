from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.fees.models import (AdvancePayment, CarryForwardDue, FeeHead,
                              FeeStructure, Invoice, InvoiceItem, StudentFeeSetup)
from apps.fees.services import FeeCalculationService
from apps.payments.models import Payment
from apps.school.models import SchoolProfile
from apps.students.models import AcademicYear, ClassRoom, Student

User = get_user_model()


class FeeEngineTests(TestCase):

    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            username='engineadmin', password='testpass123', role='ADMIN'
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
        self.room = ClassRoom.objects.create(name='Nursery', order=2)
        self.student = Student.objects.create(
            admission_no='E100', first_name='Fee', last_name='Student',
            current_class=self.room, is_active=True,
        )
        self.tuition = FeeHead.objects.create(
            name='Tuition', code='TUI', condition='monthly', frequency='monthly',
            collection_months='Baisakh,Jestha,Ashadh',
        )
        FeeStructure.objects.create(
            class_room=self.room, fee_head=self.tuition,
            academic_year=self.year, amount=Decimal('1000.00'),
        )
        self.invoice = self._make_invoice()

    def _make_invoice(self, months=('Baisakh', 'Jestha', 'Ashadh'), amounts=None):
        invoice = Invoice.objects.create(
            student=self.student,
            academic_year=self.year,
            invoice_no=f'INV-{Invoice.objects.count() + 1:06d}',
            issue_date='2026-04-14',
            due_date='2026-04-30',
        )
        for idx, month in enumerate(months):
            InvoiceItem.objects.create(
                invoice=invoice, fee_head=self.tuition,
                amount=amounts[idx] if amounts else Decimal('1000.00'),
                month=month,
            )
        return invoice

    def _single_invoice(self, month='Baisakh'):
        return self._make_invoice(months=(month,))

    def _item(self, month):
        return InvoiceItem.objects.get(invoice=self.invoice, month=month)

    def _cf(self, amount, to_year=None):
        return CarryForwardDue.objects.create(
            student=self.student,
            from_academic_year=self.prev,
            to_academic_year=to_year or self.year,
            fee_head=self.tuition,
            fee_head_name='Tuition',
            original_amount=amount,
            paid_amount=Decimal('0.00'),
            due_amount=amount,
            amount_settled=Decimal('0.00'),
            is_fully_settled=False,
        )

    def _record(self, amount, items=None, discount=0, fine=0, **kw):
        payload = {
            'student_id': self.student.id,
            'academic_year_id': self.year.id,
            'date': '2026-05-01',
            'date_bs': '2083-01-17',
            'amount': str(amount),
            'payment_mode': 'cash',
            'discount': str(discount),
            'fine': str(fine),
            'invoice_items': items if items is not None else [],
        }
        payload.update(kw)
        return self.client.post('/api/payments/record/', payload, format='json')

    def _select(self, *months):
        return [{
            'invoice_id': self.invoice.id,
            'fee_head_id': self.tuition.id,
            'month': m,
        } for m in months]

    # 1. Full payment clears the invoice --------------------------------
    def test_full_payment_marks_invoice_paid(self):
        resp = self._record(3000, items=self._select('Baisakh', 'Jestha', 'Ashadh'))
        self.assertEqual(resp.status_code, 201, resp.content)

        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_paid, Decimal('3000.00'))
        self.assertEqual(self.invoice.status, 'paid')
        self.assertTrue(self.invoice.is_paid)
        self.assertEqual(self.invoice.paid_date.strftime('%Y-%m-%d'), '2026-05-01')
        for month in ('Baisakh', 'Jestha', 'Ashadh'):
            self.assertEqual(self._item(month).amount_paid, Decimal('1000.00'))

    # 2. Partial payment leaves partial status --------------------------
    def test_partial_payment_status_partial(self):
        resp = self._record(400, items=self._select('Baisakh'))
        self.assertEqual(resp.status_code, 201, resp.content)

        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_paid, Decimal('400.00'))
        self.assertEqual(self.invoice.status, 'partial')
        self.assertFalse(self.invoice.is_paid)
        self.assertEqual(self._item('Baisakh').amount_paid, Decimal('400.00'))

    # 3. Multiple partial payments accumulate ---------------------------
    def test_multiple_partial_payments_accumulate(self):
        self.assertEqual(self._record(400, items=self._select('Baisakh')).status_code, 201)
        self.assertEqual(self._record(600, items=self._select('Baisakh')).status_code, 201)

        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_paid, Decimal('1000.00'))
        self.assertEqual(self.invoice.status, 'partial')
        self.assertEqual(self._item('Baisakh').amount_paid, Decimal('1000.00'))

        self.assertEqual(self._record(1000, items=self._select('Jestha')).status_code, 201)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_paid, Decimal('2000.00'))
        self.assertEqual(self.invoice.status, 'partial')
        self.assertEqual(self._item('Jestha').amount_paid, Decimal('1000.00'))

        self.assertEqual(self._record(1000, items=self._select('Ashadh')).status_code, 201)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.status, 'paid')
        self.assertEqual(self.invoice.amount_paid, Decimal('3000.00'))

    # 4. Carry-forward settled before current session --------------------
    def test_carry_forward_settled_first(self):
        cf = self._cf(Decimal('1000.00'))
        resp = self._record(1500, items=self._select('Baisakh'))
        self.assertEqual(resp.status_code, 201, resp.content)
        self.assertEqual(Decimal(resp.json()['carry_forward_settled']), Decimal('1000.00'))

        cf.refresh_from_db()
        self.assertEqual(cf.amount_settled, Decimal('1000.00'))
        self.assertTrue(cf.is_fully_settled)

        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_paid, Decimal('500.00'))
        self.assertEqual(self._item('Baisakh').amount_paid, Decimal('500.00'))

    # 5. Partial carry-forward settlement tracks remaining --------------
    def test_carry_forward_partial_settlement_tracks_remaining(self):
        cf = self._cf(Decimal('1000.00'))
        self.assertEqual(self._record(400, items=[]).status_code, 201)
        cf.refresh_from_db()
        self.assertEqual(cf.amount_settled, Decimal('400.00'))
        self.assertFalse(cf.is_fully_settled)

        self.assertEqual(self._record(600, items=[]).status_code, 201)
        cf.refresh_from_db()
        self.assertEqual(cf.amount_settled, Decimal('1000.00'))
        self.assertTrue(cf.is_fully_settled)

    # 6. Carry-forward only for the target session ----------------------
    def test_cf_not_settled_for_other_session(self):
        future = AcademicYear.objects.create(
            name='2084/2085', start_date='2027-04-14', end_date='2028-04-13',
            is_current=False,
        )
        cf = self._cf(Decimal('1000.00'), to_year=future)
        self.assertEqual(self._record(500, items=[]).status_code, 201)
        cf.refresh_from_db()
        self.assertEqual(cf.amount_settled, Decimal('0.00'))

    # 7. Discount reduces the real due ----------------------------------
    def test_discount_reduces_actual_due(self):
        invoice = self._single_invoice()
        # Previous-dues rule: the other unpaid Baisakh line must be included.
        resp = self._record(1900, items=[
            {'invoice_id': invoice.id, 'fee_head_id': self.tuition.id, 'month': 'Baisakh'},
            {'invoice_id': self.invoice.id, 'fee_head_id': self.tuition.id, 'month': 'Baisakh'},
        ], discount=100)
        self.assertEqual(resp.status_code, 201, resp.content)

        item = InvoiceItem.objects.get(invoice=invoice)
        self.assertEqual(item.discount, Decimal('50.00'))
        self.assertEqual(item.amount_paid, Decimal('950.00'))
        self.assertEqual(item.net_amount, Decimal('950.00'))

        invoice.refresh_from_db()
        self.assertEqual(invoice.amount_paid, Decimal('950.00'))
        self.assertEqual(invoice.status, 'paid')

    # 8. Fine is a real charge ------------------------------------------
    def test_fine_is_real_charge(self):
        resp = self._record(1000, items=self._select('Baisakh'), fine=100)
        self.assertEqual(resp.status_code, 201, resp.content)

        item = self._item('Baisakh')
        item.refresh_from_db()
        self.assertEqual(item.fine, Decimal('100.00'))
        self.assertEqual(item.amount_paid, Decimal('1000.00'))
        self.assertEqual(item.net_amount, Decimal('1100.00'))

        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_paid, Decimal('1000.00'))
        self.assertEqual(self.invoice.status, 'partial')

    # 9. Discount + fine together: net = amount - discount + fine --------
    def test_discount_plus_fine_net_formula(self):
        invoice = self._single_invoice()
        # Previous-dues rule: the other unpaid Baisakh line must be included.
        resp = self._record(1950, items=[
            {'invoice_id': invoice.id, 'fee_head_id': self.tuition.id, 'month': 'Baisakh'},
            {'invoice_id': self.invoice.id, 'fee_head_id': self.tuition.id, 'month': 'Baisakh'},
        ], discount=100, fine=50)
        self.assertEqual(resp.status_code, 201, resp.content)

        item = InvoiceItem.objects.get(invoice=invoice)
        self.assertEqual(item.discount, Decimal('50.00'))
        self.assertEqual(item.fine, Decimal('50.00'))
        self.assertEqual(item.amount_paid, Decimal('1000.00'))
        self.assertEqual(item.net_amount, Decimal('1000.00'))

        invoice.refresh_from_db()
        self.assertEqual(invoice.status, 'paid')
        self.assertEqual(invoice.amount_paid, Decimal('1000.00'))
        self.assertEqual(invoice.discount, Decimal('50.00'))
        self.assertEqual(invoice.fine, Decimal('50.00'))
        # cash exactly covers the touched nets: no advance left over.
        self.assertEqual(Decimal(resp.json()['advance']), Decimal('0.00'))

    # 10. Leftover becomes student advance ------------------------------
    def test_leftover_becomes_advance(self):
        resp = self._record(1200, items=self._select('Baisakh'))
        self.assertEqual(resp.status_code, 201, resp.content)

        self.assertEqual(Decimal(resp.json()['advance']), Decimal('200.00'))
        advance = AdvancePayment.objects.get(
            student=self.student, academic_year=self.year,
        )
        self.assertEqual(advance.total_amount, Decimal('200.00'))

    # 11. Advance offsets grand_due in the engine -----------------------
    def test_advance_offsets_grand_due(self):
        # pay 200 with no invoice selection -> becomes pure advance
        self.assertEqual(self._record(200, items=[]).status_code, 201)

        calc = FeeCalculationService(self.student, self.year, 'Baisakh').calculate()
        self.assertEqual(calc['advance']['balance'], Decimal('200.00'))
        # Baisakh only is due (1000), minus 200 advance
        self.assertEqual(calc['grand_due'], Decimal('800.00'))

    # 12. FeeStructure change never rewrites history ---------------------
    def test_fee_structure_change_does_not_change_history(self):
        FeeStructure.objects.filter(
            class_room=self.room, fee_head=self.tuition, academic_year=self.year,
        ).update(amount=Decimal('2000.00'))

        calc = FeeCalculationService(self.student, self.year, 'Baisakh').calculate()
        # existing item keeps its historical amount
        line = calc['fee_heads'][0]['months'][0]
        self.assertEqual(line['amount'], Decimal('1000.00'))
        self.assertEqual(line['due'], Decimal('1000.00'))

    # 13. Transport head excluded when not applicable --------------------
    def test_transport_skipped_when_not_applicable(self):
        transport = FeeHead.objects.create(
            name='Transport', code='TRN', condition='transport',
            frequency='monthly', collection_months='Baisakh,Jestha,Ashadh',
        )
        FeeStructure.objects.create(
            class_room=self.room, fee_head=transport,
            academic_year=self.year, amount=Decimal('500.00'),
        )
        calc = FeeCalculationService(self.student, self.year, 'Baisakh').calculate()
        names = [h['name'] for h in calc['fee_heads']]
        self.assertNotIn('Transport', names)

    # 14. Future months excluded from due --------------------------------
    def test_future_month_excluded_from_due(self):
        calc = FeeCalculationService(self.student, self.year, 'Baisakh').calculate()
        month_lines = {l['month']: l for h in calc['fee_heads'] for l in h['months']}
        self.assertEqual(month_lines['Baisakh']['status'], 'due')
        self.assertEqual(month_lines['Baisakh']['due'], Decimal('1000.00'))
        self.assertEqual(month_lines['Jestha']['status'], 'future')
        self.assertEqual(month_lines['Jestha']['required'], Decimal('0.00'))
        self.assertEqual(calc['summary']['net_due'], Decimal('1000.00'))

    # 15. Reverse restores exact per-line values -------------------------
    def test_reverse_restores_exact_lines(self):
        resp = self._record(1000, items=self._select('Baisakh'), discount=100, fine=50)
        self.assertEqual(resp.status_code, 201, resp.content)
        payment = Payment.objects.get(payment_no=resp.json()['payment_no'])

        rev = self.client.post(f'/api/payments/{payment.id}/reverse/')
        self.assertEqual(rev.status_code, 200, rev.content)

        item = self._item('Baisakh')
        item.refresh_from_db()
        self.assertEqual(item.amount_paid, Decimal('0.00'))
        self.assertEqual(item.discount, Decimal('0.00'))
        self.assertEqual(item.fine, Decimal('0.00'))

        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_paid, Decimal('0.00'))
        self.assertEqual(self.invoice.status, 'unpaid')

        payment.refresh_from_db()
        self.assertEqual(payment.status, 'Reversed')
        self.assertFalse(AdvancePayment.objects.filter(
            student=self.student, academic_year=self.year,
        ).exists())

    # 16. StudentFeeSetup rate used for new charges ----------------------
    def test_setup_rate_used_for_new_charges(self):
        StudentFeeSetup.objects.create(
            student=self.student, fee_head=self.tuition,
            academic_year=self.year, rate=Decimal('800.00'),
        )
        # Remove existing invoices so a fresh month is projected
        self.invoice.items.all().delete()
        self.invoice.delete()

        calc = FeeCalculationService(self.student, self.year, 'Shrawan').calculate()
        head = calc['fee_heads'][0]
        # projected (unbilled) month line uses the student-specific rate
        self.assertEqual(head['months'][0]['amount'], Decimal('800.00'))
        self.assertEqual(head['months'][0]['discount'], Decimal('0.00'))

    # 17. Invoice delete blocked once paid -------------------------------
    def test_invoice_delete_blocked_when_paid(self):
        self.assertEqual(self._record(1000, items=self._select('Baisakh')).status_code, 201)
        resp = self.client.delete(f'/api/fees/invoices/{self.invoice.id}/')
        self.assertEqual(resp.status_code, 400)
        self.assertTrue(Invoice.objects.filter(id=self.invoice.id).exists())

    # 18. Generate uses setup rate + sequential numbering -----------------
    def test_generate_uses_setup_rate_and_sequence(self):
        StudentFeeSetup.objects.create(
            student=self.student, fee_head=self.tuition,
            academic_year=self.year, rate=Decimal('800.00'),
        )
        self.invoice.items.all().delete()
        self.invoice.delete()

        resp = self.client.post(
            '/api/fees/invoices/generate/',
            {
                'student_ids': [self.student.id],
                'academic_year': self.year.id,
                'fee_head_ids': [self.tuition.id],
                'issue_date': '2026-04-14',
                'due_date': '2026-04-30',
                'months': ['Baisakh'],
            },
            format='json',
        )
        self.assertEqual(resp.status_code, 201, resp.content)

        invoice = Invoice.objects.get(student=self.student, academic_year=self.year)
        self.assertTrue(invoice.invoice_no.startswith('INV-'))
        item = invoice.items.get()
        self.assertEqual(item.amount, Decimal('800.00'))

    # 19. Invalid collection month rejected -------------------------------
    def test_invalid_collection_month_rejected(self):
        resp = self.client.post(
            '/api/fees/heads/',
            {
                'name': 'Bad Head', 'code': 'BAD', 'condition': 'monthly',
                'frequency': 'monthly', 'collection_months': 'Farvardin',
            },
            format='json',
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn('collection_months', resp.json())

    # 20. sync_fee_structures is neutralized ------------------------------
    def test_sync_fee_structures_no_longer_resets_amounts(self):
        resp = self.client.post(
            f'/api/fees/heads/{self.tuition.id}/sync_fee_structures/',
            {'academic_year': self.year.id},
            format='json',
        )
        self.assertEqual(resp.status_code, 200)
        fs = FeeStructure.objects.get(
            class_room=self.room, fee_head=self.tuition, academic_year=self.year,
        )
        self.assertEqual(fs.amount, Decimal('1000.00'))

    # 21. Payment exceeding selection becomes advance (never lost) --------
    def test_excess_payment_is_never_lost(self):
        resp = self._record(99999, items=self._select('Baisakh'))
        self.assertEqual(resp.status_code, 201, resp.content)
        self.assertEqual(Decimal(resp.json()['advance']), Decimal('98999.00'))
        self.assertEqual(self._item('Baisakh').amount_paid, Decimal('1000.00'))
        self.assertEqual(self._item('Baisakh').balance, Decimal('0.00'))
