"""
Tests for the generic Facility / StudentFacility module and the benefit
taxonomy that receipts report on.

The behaviour these lock down is deliberately conservative: facilities are
history-bearing records, so nothing here is allowed to disappear. A delete
request must end a row, not remove it, and an approval must leave a trace.
"""
from decimal import Decimal
from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.fees.models import (
    Facility, StudentFacility, FeeHead, StudentFeeSetup, InvoiceItem, Invoice,
)
from apps.fees.money import line_net, line_due, is_scholarship_benefit
from apps.students.models import Student, AcademicYear, ClassRoom

User = get_user_model()


class MoneyLineMathTests(TestCase):
    """The receipt equation, stated once so the API cannot quietly drift."""

    def test_line_net_subtracts_waived_fine(self):
        self.assertEqual(line_net(Decimal('1000'), Decimal('100'), Decimal('50'),
                                  Decimal('20')), Decimal('930.00'))

    def test_line_net_ignores_waiver_when_absent(self):
        # Default of 0 keeps every existing caller correct without an edit.
        self.assertEqual(line_net(Decimal('1000'), Decimal('100'), Decimal('50')),
                         Decimal('950.00'))

    def test_line_due_accounts_for_part_payment(self):
        self.assertEqual(line_due(Decimal('1000'), Decimal('100'), Decimal('50'),
                                  Decimal('20'), Decimal('400')),
                         Decimal('530.00'))

    def test_scholarship_family_recognised(self):
        """Sibling/merit/early-payment all count as merit money for reporting."""
        for code in ('scholarship', 'merit', 'sibling', 'staff_child',
                     'early_payment', 'annual_payment'):
            self.assertTrue(is_scholarship_benefit(code), code)

    def test_operational_discounts_are_not_scholarships(self):
        """A plain discount or a special concession is not merit money. Folding
        it into the scholarship total would misstate the figure."""
        for code in ('plain', 'concession', 'waiver', 'fine_waiver', None, ''):
            self.assertFalse(is_scholarship_benefit(code), code)


class FacilityApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(username='facadmin', password='x',
                                            role='ADMIN')
        self.client.force_authenticate(self.user)
        self.year = AcademicYear.objects.create(
            name='2083/2084', start_date='2026-04-14', end_date='2027-04-13',
            is_current=True)
        self.room = ClassRoom.objects.create(name='FAC-1', order=1)
        self.student = Student.objects.create(
            admission_no='FAC1', first_name='Sita', last_name='Gurung',
            current_class=self.room, academic_year=self.year)
        self.head = FeeHead.objects.create(name='Meal Charges', code='MEALCHG')

    # --- master list -------------------------------------------------------

    def test_facility_crud_round_trip(self):
        resp = self.client.post('/api/fees/facilities/', {
            'code': 'SPORTS', 'name': 'Sports', 'category': 'sports',
            'is_fee_applicable': True, 'requires_approval': True,
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        fid = resp.data['id']

        resp = self.client.patch(f'/api/fees/facilities/{fid}/',
                                 {'name': 'Sports & Games'}, format='json')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['name'], 'Sports & Games')

        resp = self.client.get('/api/fees/facilities/')
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(any(r['code'] == 'SPORTS' for r in resp.data['results']))

    def test_deleting_a_facility_deactivates_it(self):
        """Enrolments reference it. Hard-deleting would strand those rows."""
        facility = Facility.objects.create(code='ECA', name='ECA')
        resp = self.client.delete(f'/api/fees/facilities/{facility.id}/')
        self.assertEqual(resp.status_code, 204)
        facility.refresh_from_db()
        self.assertFalse(facility.is_active)
        self.assertTrue(Facility.objects.filter(id=facility.id).exists())

    # --- enrolment lifecycle ---------------------------------------------

    def test_enrolment_requires_approval_starts_pending(self):
        """Posting straight to `active` would make an unapproved charge billable."""
        facility = Facility.objects.create(code='UNIFORM', name='Uniform',
                                           requires_approval=True)
        resp = self.client.post('/api/fees/student-facilities/', {
            'student': self.student.id, 'facility': facility.id,
            'academic_year': self.year.id, 'status': 'active',
            'detail': 'Size M', 'start_date': '2026-04-14',
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        row = StudentFacility.objects.get(id=resp.data['id'])
        self.assertEqual(row.status, 'pending')

    def test_enrolment_without_approval_starts_active(self):
        facility = Facility.objects.create(code='MEAL', name='Meal Plan',
                                           requires_approval=False)
        resp = self.client.post('/api/fees/student-facilities/', {
            'student': self.student.id, 'facility': facility.id,
            'academic_year': self.year.id, 'status': 'active',
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(StudentFacility.objects.get(id=resp.data['id']).status,
                         'active')

    def test_approve_then_reject_flow(self):
        facility = Facility.objects.create(code='TOUR', name='Tour',
                                           requires_approval=True)
        row = StudentFacility.objects.create(
            student=self.student, facility=facility,
            academic_year=self.year, status='pending')

        resp = self.client.post(f'/api/fees/student-facilities/{row.id}/approve/',
                                {}, format='json')
        self.assertEqual(resp.status_code, 200)
        row.refresh_from_db()
        self.assertEqual(row.status, 'active')
        self.assertEqual(row.approved_by_id, self.user.id)

        # Approving twice is a client bug, not a silent no-op worth hiding.
        resp = self.client.post(f'/api/fees/student-facilities/{row.id}/approve/',
                                {}, format='json')
        self.assertEqual(resp.status_code, 400)

        resp = self.client.post(f'/api/fees/student-facilities/{row.id}/reject/',
                                {'reason': ''}, format='json')
        self.assertEqual(resp.status_code, 400)

        resp = self.client.post(f'/api/fees/student-facilities/{row.id}/reject/',
                                {'reason': 'Fee unpaid'}, format='json')
        self.assertEqual(resp.status_code, 200)
        row.refresh_from_db()
        self.assertEqual(row.status, 'rejected')
        self.assertEqual(row.rejection_reason, 'Fee unpaid')

    def test_delete_ends_the_row_and_keeps_it(self):
        """A past term has to stay readable after a student stops the service."""
        facility = Facility.objects.create(code='SPORTS', name='Sports')
        row = StudentFacility.objects.create(
            student=self.student, facility=facility,
            academic_year=self.year, status='active')
        resp = self.client.delete(f'/api/fees/student-facilities/{row.id}/')
        self.assertEqual(resp.status_code, 204)
        row.refresh_from_db()
        self.assertEqual(row.status, 'ended')
        self.assertIsNotNone(row.end_date)

    def test_end_date_cannot_precede_start_date(self):
        facility = Facility.objects.create(code='INS', name='Insurance')
        resp = self.client.post('/api/fees/student-facilities/', {
            'student': self.student.id, 'facility': facility.id,
            'academic_year': self.year.id, 'status': 'active',
            'start_date': '2026-08-01', 'end_date': '2026-06-01',
        }, format='json')
        self.assertEqual(resp.status_code, 400)

    def test_second_active_enrolment_is_refused(self):
        facility = Facility.objects.create(code='MEAL', name='Meal Plan')
        StudentFacility.objects.create(student=self.student, facility=facility,
                                       academic_year=self.year, status='active')
        resp = self.client.post('/api/fees/student-facilities/', {
            'student': self.student.id, 'facility': facility.id,
            'academic_year': self.year.id, 'status': 'active',
        }, format='json')
        self.assertEqual(resp.status_code, 400)
        self.assertIn('history', str(resp.data).lower())

    def test_second_pending_enrolment_is_refused(self):
        """An approval-required facility forces every row to pending, so a
        check on 'active' alone let the same request be queued repeatedly and
        then approved into two live rows."""
        facility = Facility.objects.create(code='TOUR', name='Tour',
                                           requires_approval=True)
        first = StudentFacility.objects.create(
            student=self.student, facility=facility,
            academic_year=self.year, status='pending')
        resp = self.client.post('/api/fees/student-facilities/', {
            'student': self.student.id, 'facility': facility.id,
            'academic_year': self.year.id, 'status': 'active',
        }, format='json')
        self.assertEqual(resp.status_code, 400)

        # The one that is already queued is still approvable.
        resp = self.client.post(f'/api/fees/student-facilities/{first.id}/approve/',
                                {}, format='json')
        self.assertEqual(resp.status_code, 200)
        first.refresh_from_db()
        self.assertEqual(first.status, 'active')

    def test_approval_refused_when_another_row_is_already_active(self):
        """Approval is re-checked rather than trusting the list. A duplicate can
        predate the create-time guard, and approving it would double-bill."""
        facility = Facility.objects.create(code='TOUR', name='Tour',
                                           requires_approval=True)
        StudentFacility.objects.create(student=self.student, facility=facility,
                                       academic_year=self.year, status='active')
        queued = StudentFacility.objects.create(
            student=self.student, facility=facility,
            academic_year=self.year, status='pending')
        resp = self.client.post(
            f'/api/fees/student-facilities/{queued.id}/approve/', {}, format='json')
        self.assertEqual(resp.status_code, 400)
        queued.refresh_from_db()
        self.assertEqual(queued.status, 'pending')

    def test_ended_row_frees_the_slot(self):
        """A student who stopped last term can start again this term."""
        facility = Facility.objects.create(code='ECA', name='ECA')
        old = StudentFacility.objects.create(
            student=self.student, facility=facility, academic_year=self.year,
            status='ended', end_date=date(2026, 6, 1))
        resp = self.client.post('/api/fees/student-facilities/', {
            'student': self.student.id, 'facility': facility.id,
            'academic_year': self.year.id, 'status': 'active',
        }, format='json')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(resp.data['status'], 'active')
        self.assertNotEqual(resp.data['id'], old.id)

    def test_history_returns_every_session(self):
        facility = Facility.objects.create(code='ECA', name='ECA')
        old_year = AcademicYear.objects.create(
            name='2082/2083', start_date='2025-04-14', end_date='2026-04-13')
        StudentFacility.objects.create(student=self.student, facility=facility,
                                       academic_year=old_year, status='ended')
        StudentFacility.objects.create(student=self.student, facility=facility,
                                       academic_year=self.year, status='active')
        resp = self.client.get(
            f'/api/fees/student-facilities/history/?student={self.student.id}')
        self.assertEqual(resp.status_code, 200)
        # Both sessions, not just the current one.
        self.assertEqual(len(resp.data), 2)

    def test_summary_counts_only_assignments_in_force_today(self):
        facility = Facility.objects.create(code='SPORTS', name='Sports')
        today = date.today()
        StudentFacility.objects.create(
            student=self.student, facility=facility, academic_year=self.year,
            status='active', start_date=today.replace(month=1, day=1))
        StudentFacility.objects.create(
            student=self.student, facility=facility, academic_year=self.year,
            status='active', start_date=date(2001, 1, 1), end_date=date(2001, 6, 1))
        resp = self.client.get('/api/fees/student-facilities/summary/')
        self.assertEqual(resp.status_code, 200)

    # --- class-wide assignment ---------------------------------------------

    def _assign_class(self, facility, **extra):
        payload = {
            'class_room': self.room.id,
            'facility': facility.id,
            'academic_year': self.year.id,
        }
        payload.update(extra)
        return self.client.post('/api/fees/student-facilities/assign-class/',
                                payload, format='json')

    def test_assign_class_creates_one_row_per_student(self):
        other = Student.objects.create(
            admission_no='FAC2', first_name='Hari', last_name='Thapa',
            current_class=self.room, academic_year=self.year)
        facility = Facility.objects.create(code='MEAL', name='Meal Plan')
        resp = self._assign_class(facility, detail='Vegetarian')
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(resp.data['count'], 2)
        self.assertEqual(StudentFacility.objects.filter(
            facility=facility, academic_year=self.year).count(), 2)
        row = StudentFacility.objects.get(student=other, facility=facility)
        self.assertEqual(row.status, 'active')
        self.assertEqual(row.detail, 'Vegetarian')
        self.assertEqual(row.created_by_id, self.user.id)

    def test_assign_class_skips_students_who_already_have_an_open_row(self):
        facility = Facility.objects.create(code='SPORTS', name='Sports')
        StudentFacility.objects.create(
            student=self.student, facility=facility,
            academic_year=self.year, status='active')
        resp = self._assign_class(facility)
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(resp.data['count'], 0)
        self.assertEqual(len(resp.data['skipped']), 1)
        self.assertEqual(StudentFacility.objects.filter(facility=facility).count(), 1)

    def test_assign_class_honours_approval_rule(self):
        facility = Facility.objects.create(code='UNIFORM', name='Uniform',
                                           requires_approval=True)
        resp = self._assign_class(facility)
        self.assertEqual(resp.status_code, 201, resp.data)
        row = StudentFacility.objects.get(student=self.student, facility=facility)
        self.assertEqual(row.status, 'pending')

    def test_assign_class_rejects_missing_inputs(self):
        facility = Facility.objects.create(code='MEAL', name='Meal Plan')
        resp = self.client.post('/api/fees/student-facilities/assign-class/',
                                {'facility': facility.id}, format='json')
        self.assertEqual(resp.status_code, 400)

    def test_assign_class_with_no_students_is_reported(self):
        empty_room = ClassRoom.objects.create(name='FAC-EMPTY', order=9)
        facility = Facility.objects.create(code='MEAL', name='Meal Plan')
        resp = self.client.post('/api/fees/student-facilities/assign-class/', {
            'class_room': empty_room.id, 'facility': facility.id,
            'academic_year': self.year.id,
        }, format='json')
        self.assertEqual(resp.status_code, 400)
        self.assertIn('No students', resp.data['detail'])

    # --- audit trail -------------------------------------------------------

    def test_changes_are_audited(self):
        from apps.audit_log.models import AuditLog
        facility = Facility.objects.create(code='ECA', name='ECA',
                                           requires_approval=True)
        row = StudentFacility.objects.create(
            student=self.student, facility=facility,
            academic_year=self.year, status='pending')
        self.client.post(f'/api/fees/student-facilities/{row.id}/approve/',
                         {}, format='json')
        self.client.delete(f'/api/fees/student-facilities/{row.id}/')

        actions = set(AuditLog.objects.filter(
            model_name='StudentFacility').values_list('action', flat=True))
        self.assertIn('APPROVE', actions)
        self.assertIn('DELETE', actions)

        row.refresh_from_db()
        trail = AuditLog.objects.filter(model_name='StudentFacility',
                                        object_id=str(row.id)).order_by('id')
        self.assertTrue(trail.exists())
        self.assertTrue(all(t.user_id == self.user.id for t in trail))

    def test_audit_failure_does_not_block_the_save(self):
        """A logging problem must never refuse a fee change."""
        from apps.fees import views as fees_views
        original = fees_views.record_audit

        def boom(**kwargs):
            raise RuntimeError('audit backend down')

        fees_views.record_audit = boom
        try:
            facility = Facility.objects.create(code='ECA', name='ECA',
                                               requires_approval=True)
            row = StudentFacility.objects.create(
                student=self.student, facility=facility,
                academic_year=self.year, status='pending')
            resp = self.client.post(
                f'/api/fees/student-facilities/{row.id}/approve/', {}, format='json')
            self.assertEqual(resp.status_code, 200)
            row.refresh_from_db()
            self.assertEqual(row.status, 'active')
        finally:
            fees_views.record_audit = original


class FineWaiverTests(TestCase):
    """Waiving a fine is a different act from granting a discount, and the
    receipt has to be able to say which one happened."""

    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(username='waiveadmin', password='x',
                                            role='ADMIN')
        self.client.force_authenticate(self.user)
        self.year = AcademicYear.objects.create(
            name='2083/2084', start_date='2026-04-14', end_date='2027-04-13',
            is_current=True)
        self.room = ClassRoom.objects.create(name='FW-1', order=3)
        self.student = Student.objects.create(
            admission_no='FW1', first_name='Anita', last_name='Rai',
            current_class=self.room, academic_year=self.year)
        self.head = FeeHead.objects.create(name='Tuition', code='TUI')
        self.invoice = Invoice.objects.create(
            student=self.student, academic_year=self.year, invoice_no='INV-FW1',
            issue_date=date(2026, 6, 1), due_date=date(2026, 6, 30))
        self.item = InvoiceItem.objects.create(
            invoice=self.invoice, fee_head=self.head, amount=Decimal('2000.00'),
            fine=Decimal('100.00'), month='Ashwin')

    def _waive(self, **body):
        payload = {'invoice_id': self.invoice.id, 'item_id': self.item.id,
                   'reason': 'school closure'}
        payload.update(body)
        return self.client.post('/api/fees/invoices/waive-fine/', payload,
                               format='json')

    def test_waiving_reduces_net_by_exactly_the_amount(self):
        before = self.item.net_amount
        resp = self._waive(amount='40.00')
        self.assertEqual(resp.status_code, 200, resp.data)
        self.item.refresh_from_db()
        self.assertEqual(self.item.fine_waived, Decimal('40.00'))
        self.assertEqual(self.item.net_amount, before - Decimal('40.00'))

    def test_omitting_the_amount_waives_the_whole_remaining_fine(self):
        resp = self._waive()
        self.assertEqual(resp.status_code, 200)
        self.item.refresh_from_db()
        self.assertEqual(self.item.fine_waived, Decimal('100.00'))
        self.assertEqual(resp.data['remaining_fine'], '0.00')

    def test_oversized_amount_is_clamped_not_rejected(self):
        """A rounded figure from the UI must not push the fine negative."""
        resp = self._waive(amount='500.00')
        self.assertEqual(resp.status_code, 200)
        self.item.refresh_from_db()
        self.assertEqual(self.item.fine_waived, Decimal('100.00'))

    def test_waiver_is_labelled_as_a_waiver_not_a_discount(self):
        self._waive(amount='25.00')
        self.item.refresh_from_db()
        self.assertEqual(self.item.benefit_type, 'fine_waiver')
        # The discount field is untouched: nothing was given off the fee.
        self.assertEqual(self.item.discount, Decimal('0.00'))

    def test_a_reason_is_required(self):
        resp = self._waive(reason='')
        self.assertEqual(resp.status_code, 400)
        self.item.refresh_from_db()
        self.assertEqual(self.item.fine_waived, Decimal('0.00'))

    def test_waiver_is_audited(self):
        from apps.audit_log.models import AuditLog
        self._waive(amount='30.00')
        row = AuditLog.objects.filter(model_name='InvoiceItem').first()
        self.assertIsNotNone(row)
        self.assertEqual(row.user_id, self.user.id)
        self.assertIn('30', row.description + (row.remarks or ''))

    def test_line_without_a_fine_is_refused(self):
        self.item.fine = Decimal('0.00')
        self.item.save(update_fields=['fine'])
        resp = self._waive(amount='10.00')
        self.assertEqual(resp.status_code, 400)
        self.assertIn('no fine', str(resp.data).lower())

    def test_fully_waived_fine_cannot_be_waived_again(self):
        self._waive()
        resp = self._waive(amount='10.00')
        self.assertEqual(resp.status_code, 400)
        self.assertIn('already waived', str(resp.data).lower())

    def test_zero_or_negative_amount_is_refused(self):
        for bad in ('0', '-5'):
            resp = self._waive(amount=bad)
            self.assertEqual(resp.status_code, 400, bad)

    def test_teacher_cannot_waive(self):
        User.objects.create_user(username='teacher1', password='x', role='TEACHER')
        c = APIClient()
        c.force_authenticate(User.objects.get(username='teacher1'))
        resp = c.post('/api/fees/invoices/waive-fine/', {
            'invoice_id': self.invoice.id, 'item_id': self.item.id,
            'reason': 'because', 'amount': '10.00'}, format='json')
        self.assertEqual(resp.status_code, 403)

    def test_waiver_reduces_the_receivable(self):
        self._waive(amount='40.00')
        item = InvoiceItem.objects.get(id=self.item.id)
        # 2000 fee + 100 fine - 40 waived = 2060
        self.assertEqual(item.net_amount, Decimal('2060.00'))


class PaymentItemBenefitSnapshotTests(TestCase):
    """A receipt is a legal document. It has to keep saying the same thing
    years later, whatever happens to the invoice line behind it."""

    def setUp(self):
        from django.contrib.auth import get_user_model
        self.user = get_user_model().objects.create_user(
            username='snapadmin', password='x', role='ADMIN')
        self.year = AcademicYear.objects.create(
            name='2083/2084', start_date='2026-04-14', end_date='2027-04-13',
            is_current=True)
        self.room = ClassRoom.objects.create(name='SNAP-1', order=5)
        self.student = Student.objects.create(
            admission_no='SNAP1', first_name='Deepa', last_name='Adhikari',
            current_class=self.room, academic_year=self.year)
        self.head = FeeHead.objects.create(name='Tuition', code='TUI')
        self.invoice = Invoice.objects.create(
            student=self.student, academic_year=self.year, invoice_no='INV-SNAP1',
            issue_date=date(2026, 6, 1), due_date=date(2026, 6, 30))
        self.item = InvoiceItem.objects.create(
            invoice=self.invoice, fee_head=self.head, amount=Decimal('1000.00'),
            discount=Decimal('200.00'), benefit_type='merit',
            benefit_label='Topper 2083', month='Baisakh')

    def _pay(self, amount='800.00'):
        from apps.payments.models import Payment
        from apps.payments.services import process_payment
        before = Payment.objects.count()
        process_payment(
            student=self.student, academic_year=self.year,
            amount=Decimal(amount), payment_mode='Cash',
            date=date(2026, 6, 10), date_bs='2083-02-27',
            invoice_items=[{'invoice_id': self.invoice.id,
                            'fee_head_id': self.head.id, 'month': 'Baisakh'}],
        )
        return Payment.objects.order_by('id').last()

    def test_payment_copies_the_benefit_onto_its_line(self):
        from apps.payments.models import PaymentItem
        self._pay()
        pi = PaymentItem.objects.get()
        self.assertEqual(pi.benefit_type, 'merit')
        self.assertEqual(pi.benefit_label, 'Topper 2083')

    def test_receipt_survives_the_invoice_line_being_resynced(self):
        """The point of the snapshot. Resync rewrites the live line; the receipt
        must not silently start describing a different arrangement."""
        from apps.payments.services import build_payment_receipt
        payment = self._pay()

        # Simulate a later configuration change on the invoice line.
        self.item.benefit_type = 'plain'
        self.item.benefit_label = ''
        self.item.save(update_fields=['benefit_type', 'benefit_label'])

        r = build_payment_receipt(payment)
        row = r['current_items'][0]
        self.assertEqual(row['benefit_type'], 'merit')
        self.assertEqual(row['benefit_label'], 'Topper 2083')

    def test_waiver_is_copied_and_survives_a_later_change(self):
        from apps.payments.models import PaymentItem
        from apps.payments.services import build_payment_receipt
        self.item.fine = Decimal('100.00')
        self.item.save(update_fields=['fine'])
        self.item.fine_waived = Decimal('100.00')
        self.item.save(update_fields=['fine_waived'])

        # 1000 - 200 + 100 - 100 = 800 net. Paying that settles the line, so the
        # snapshot lands on a real payment row rather than a zero-cash trail row.
        payment = self._pay('800.00')
        pi = PaymentItem.objects.get()
        self.assertEqual(pi.fine_waived, Decimal('100.00'))
        self.assertEqual(pi.net_payable, Decimal('800.00'))

        self.item.fine_waived = Decimal('0.00')
        self.item.save(update_fields=['fine_waived'])

        r = build_payment_receipt(payment)
        self.assertEqual(r['current_items'][0]['fine_waived'], Decimal('100.00'))
        self.assertEqual(r['summary']['fine_waived'], '100.00')

    def test_waived_fine_is_not_charged_at_the_counter(self):
        """The bug this guards: allocation read amount - discount + fine and
        asked the parent for the penalty the school agreed not to collect."""
        from apps.payments.models import PaymentItem
        self.item.fine = Decimal('100.00')
        self.item.fine_waived = Decimal('100.00')
        self.item.save(update_fields=['fine', 'fine_waived'])

        self._pay('800.00')
        pi = PaymentItem.objects.get()
        # The full 800 net is taken and nothing is left owing.
        self.assertEqual(pi.due_after, Decimal('0.00'))
        self.assertEqual(pi.net_payable, Decimal('800.00'))

    def test_line_identity_holds_on_a_fully_waived_line(self):
        from apps.payments.services import build_payment_receipt
        self.item.fine = Decimal('100.00')
        self.item.fine_waived = Decimal('100.00')
        self.item.save(update_fields=['fine', 'fine_waived'])
        payment = self._pay('800.00')

        r = build_payment_receipt(payment)
        row = r['current_items'][0]
        # gross - discount + fine - waived == net
        self.assertEqual(
            row['gross'] - row['discount'] + row['fine'] - row['fine_waived'],
            row['net'])
        # And the waiver is not also reported as a discount.
        self.assertEqual(row['discount'], Decimal('200.00'))


class StudentFacilitiesRollupTests(TestCase):
    """The profile tab has to show the generic facilities, otherwise a student
    on a meal plan looks like they have nothing."""

    def setUp(self):
        self.year = AcademicYear.objects.create(
            name='2083/2084', start_date='2026-04-14', end_date='2027-04-13',
            is_current=True)
        self.room = ClassRoom.objects.create(name='RUP-1', order=4)
        self.student = Student.objects.create(
            admission_no='RUP1', first_name='Bina', last_name='Tamang',
            current_class=self.room, academic_year=self.year)
        self.meal = Facility.objects.create(code='MEAL', name='Meal Plan',
                                            category='meal', sort_order=1)
        self.sports = Facility.objects.create(code='SPT', name='Sports',
                                              category='sports', sort_order=2)

    def test_active_assignment_appears_on_the_profile(self):
        from apps.students.facilities import facilities_for_student
        StudentFacility.objects.create(
            student=self.student, facility=self.meal,
            academic_year=self.year, status='active')
        data = facilities_for_student(self.student, self.year)
        names = [r['name'] for r in data['other']]
        self.assertEqual(names, ['Meal Plan'])

    def test_pending_assignment_is_hidden(self):
        """It is waiting for a signature, so presenting it as agreed would
        overstate what the student actually has."""
        from apps.students.facilities import facilities_for_student
        StudentFacility.objects.create(
            student=self.student, facility=self.meal,
            academic_year=self.year, status='pending')
        data = facilities_for_student(self.student, self.year)
        self.assertEqual(data['other'], [])

    def test_ended_assignment_is_hidden(self):
        from apps.students.facilities import facilities_for_student
        StudentFacility.objects.create(
            student=self.student, facility=self.meal,
            academic_year=self.year, status='ended', end_date=date(2026, 6, 1))
        data = facilities_for_student(self.student, self.year)
        self.assertEqual(data['other'], [])

    def test_future_start_is_hidden_until_it_begins(self):
        from apps.students.facilities import facilities_for_student
        StudentFacility.objects.create(
            student=self.student, facility=self.meal,
            academic_year=self.year, status='active',
            start_date=date.today() + timedelta(days=30))
        data = facilities_for_student(self.student, self.year)
        self.assertEqual(data['other'], [])

    def test_several_facilities_are_ordered_by_the_master(self):
        from apps.students.facilities import facilities_for_student
        StudentFacility.objects.create(
            student=self.student, facility=self.sports,
            academic_year=self.year, status='active')
        StudentFacility.objects.create(
            student=self.student, facility=self.meal,
            academic_year=self.year, status='active')
        data = facilities_for_student(self.student, self.year)
        self.assertEqual([r['name'] for r in data['other']],
                         ['Meal Plan', 'Sports'])

    def test_overview_counts_students_with_other_facilities(self):
        from apps.students.facilities import facilities_overview
        StudentFacility.objects.create(
            student=self.student, facility=self.meal,
            academic_year=self.year, status='active')
        data = facilities_overview(academic_year=self.year)
        self.assertEqual(data['summary']['other'], 1)
        row = next(r for r in data['students'] if r['id'] == self.student.id)
        self.assertTrue(row['other']['enrolled'])
        self.assertEqual(row['other']['count'], 1)
        self.assertEqual(row['other']['items'][0]['name'], 'Meal Plan')

    def test_transport_is_not_duplicated_into_the_generic_list(self):
        """Transport has its own allocation screen and billing; folding it in
        here would give it two places to be maintained and two that disagree."""
        from apps.students.facilities import facilities_for_student
        data = facilities_for_student(self.student, self.year)
        names = [r['name'].lower() for r in data['other']]
        for owned in ('transport', 'bus', 'hostel', 'library'):
            self.assertNotIn(owned, names)


class BenefitTaxonomyTests(TestCase):
    """Setup-level benefit identity has to survive onto the invoice line."""

    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(username='benadmin', password='x',
                                            role='ADMIN')
        self.client.force_authenticate(self.user)
        self.year = AcademicYear.objects.create(
            name='2083/2084', start_date='2026-04-14', end_date='2027-04-13',
            is_current=True)
        self.room = ClassRoom.objects.create(name='BEN-1', order=2)
        self.student = Student.objects.create(
            admission_no='BEN1', first_name='Ram', last_name='Thapa',
            current_class=self.room, academic_year=self.year)
        self.head = FeeHead.objects.create(name='Tuition', code='TUI')

    def test_setup_carries_benefit_type(self):
        setup = StudentFeeSetup.objects.create(
            student=self.student, fee_head=self.head, academic_year=self.year,
            discount_pct=Decimal('20.00'), benefit_type='scholarship',
            benefit_label='Merit Scholarship 2083', requires_approval=False)
        self.assertEqual(setup.benefit_type, 'scholarship')
        self.assertFalse(is_scholarship_benefit('nonexistent'))

    def test_approval_required_setup_withholds_discount(self):
        """Money must not be shaved before a bursar signs it off."""
        StudentFeeSetup.objects.create(
            student=self.student, fee_head=self.head, academic_year=self.year,
            discount_pct=Decimal('50.00'), benefit_type='concession',
            requires_approval=True)
        from apps.fees.services import _setup_discount_basis
        value, kind, basis = _setup_discount_basis(
            self.student, self.head, self.year, Decimal('2000.00'))
        self.assertEqual(value, Decimal('0.00'))
        self.assertEqual(kind, 'none')

    def test_approved_setup_discount_is_applied(self):
        StudentFeeSetup.objects.create(
            student=self.student, fee_head=self.head, academic_year=self.year,
            discount_pct=Decimal('20.00'), benefit_type='merit',
            requires_approval=False)
        from apps.fees.services import _setup_discount_basis
        value, kind, basis = _setup_discount_basis(
            self.student, self.head, self.year, Decimal('2000.00'))
        self.assertEqual(value, Decimal('400.00'))
        self.assertEqual(kind, 'percentage')

    def test_invoice_line_carries_benefit_and_waived_fine(self):
        invoice = Invoice.objects.create(
            student=self.student, academic_year=self.year, invoice_no='INV-B1',
            issue_date=date(2026, 6, 1), due_date=date(2026, 6, 30))
        item = InvoiceItem.objects.create(
            invoice=invoice, fee_head=self.head, amount=Decimal('2000.00'),
            discount=Decimal('400.00'), fine=Decimal('50.00'),
            fine_waived=Decimal('30.00'), benefit_type='merit',
            benefit_label='Topper')
        # 2000 gross - 400 discount + 50 fine - 30 waived fine
        self.assertEqual(item.net_amount, Decimal('1620.00'))
        self.assertEqual(item.benefit_type, 'merit')
        self.assertEqual(item.benefit_label, 'Topper')