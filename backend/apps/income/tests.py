"""Income module tests — verify the full accounting-integrated income flow.

Covers the key scenarios:
  TEST 1  Cash donation income -> income + receipt voucher + journal + ledger
  TEST 2  Bank income -> Dr bank account / Cr income account
  TEST 3  Student fee payment -> single system income, no duplicate
  TEST 4  Duplicate reference number is rejected
  TEST 5  Posted income is reversed (not deleted), reversal voucher created
  TEST 6  Closed fiscal year blocks new income
  TEST 7  Taxable income posts VAT Payable as a separate credit line
  TEST 8  Unauthorized user cannot approve (RBAC)
  TEST 9  Posted income cannot be edited
  TEST 10 Receipt endpoint returns school data + centralized signatures
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounting.models import BankAccount, ChartOfAccount, LedgerReport, Voucher, VoucherItem
from apps.fees.models import FeeHead, Invoice
from apps.income.models import IncomeCategory, IncomeTransaction
from apps.income.services import record_fee_payment_income
from apps.payments.models import Payment, PaymentItem
from apps.school.models import FiscalYear, SchoolProfile
from apps.students.models import AcademicYear, ClassRoom, Student

User = get_user_model()


class IncomeApiTestCase(TestCase):

    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_user(
            username='admin', password='pass12345', role='ADMIN'
        )
        self.teacher = User.objects.create_user(
            username='teacher', password='pass12345', role='TEACHER'
        )
        self.client.force_authenticate(self.admin)

        self.fy = FiscalYear.objects.create(
            name='2082/2083', start_date='2025-07-16', end_date='2026-07-15',
            is_current=True,
        )
        self.ay = AcademicYear.objects.create(
            name='2082/2083', start_date='2025-07-16', end_date='2026-07-15',
            is_current=True,
        )
        self.classroom = ClassRoom.objects.create(name='Grade 10')

        self.cash = ChartOfAccount.objects.create(
            name='Cash in Hand', code='11100', account_type='Asset'
        )
        self.bank_asset = ChartOfAccount.objects.create(
            name='Bank Accounts', code='11300', account_type='Asset'
        )
        self.donation = ChartOfAccount.objects.create(
            name='Donation/Sponsorship', code='42100', account_type='Income'
        )
        self.tuition = ChartOfAccount.objects.create(
            name='Tuition Fee', code='41200', account_type='Income'
        )
        self.bank_account = BankAccount.objects.create(
            bank_name='Nepal Bank', account_name='School A/C',
            account_no='NB-1001', account_type='current',
        )

        self.donation_cat = IncomeCategory.objects.create(
            name='Donation', code='DONATION', income_account=self.donation,
            default_payment_method='Cash',
        )
        self.tax_cat = IncomeCategory.objects.create(
            name='Taxable Service', code='TAX_SERVICE',
            income_account=self.donation, default_payment_method='Cash',
            tax_applicable=True, tax_rate=Decimal('13.00'),
        )

    def _income_payload(self, category=None, amount='1000', method='Cash',
                        reference='REF-001', status='Posted', date='2026-01-05',
                        date_bs='2079-09-21'):
        return {
            'title': 'Donation from Mr. Sharma',
            'description': 'Annual donation',
            'reference_number': reference,
            'date': date,
            'date_bs': date_bs,
            'category': (category or self.donation_cat).id,
            'source_type': 'Donor',
            'source_name': 'Mr. Sharma',
            'payer_name': 'Mr. Sharma',
            'contact_number': '9800000000',
            'amount': amount,
            'payment_method': method,
            'bank_account': self.bank_account.id if method in (
                'Bank', 'Cheque', 'Online Transfer', 'QR', 'Mobile Banking',
                'Card', 'eSewa', 'Khalti', 'IME Pay') else None,
            'status': status,
        }

    # ------------------------------------------------------------- TEST 1
    def test_cash_donation_income_posts_full_accounting_trail(self):
        resp = self.client.post('/api/income/transactions/', self._income_payload(), format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        tx = IncomeTransaction.objects.get(pk=resp.data['id'])
        self.assertEqual(tx.status, 'Posted')
        self.assertEqual(tx.source, 'manual')
        self.assertEqual(tx.income_no[:4], 'INC-')

        # Voucher exists and is posted
        self.assertIsNotNone(tx.voucher)
        self.assertEqual(tx.voucher.status, 'Posted')
        self.assertEqual(tx.voucher.voucher_type, 'Receipt')
        items = tx.voucher.items.all()
        self.assertEqual(items.count(), 2)
        dr = [i for i in items if i.debit > 0]
        cr = [i for i in items if i.credit > 0]
        self.assertEqual(len(dr), 1)
        self.assertEqual(len(cr), 1)
        self.assertEqual(dr[0].account, self.cash)          # Dr Cash
        self.assertEqual(cr[0].account, self.donation)      # Cr Income
        self.assertEqual(dr[0].debit, Decimal('1000.00'))
        self.assertEqual(cr[0].credit, Decimal('1000.00'))

        # Ledger updated
        cash_ledger = LedgerReport.objects.get(account=self.cash, fiscal_year=self.fy)
        self.assertEqual(cash_ledger.total_debit, Decimal('1000.00'))
        income_ledger = LedgerReport.objects.get(account=self.donation, fiscal_year=self.fy)
        self.assertEqual(income_ledger.total_credit, Decimal('1000.00'))

        # Receipt data includes school (centralized signatures)
        receipt = self.client.get(f'/api/income/transactions/{tx.id}/receipt/')
        self.assertEqual(receipt.status_code, 200)
        self.assertIn('income', receipt.data)
        self.assertIn('school', receipt.data)

        # Journal endpoint exposes the trail
        journal = self.client.get(f'/api/income/transactions/{tx.id}/journal/')
        self.assertEqual(journal.status_code, 200)
        self.assertEqual(len(journal.data['voucher']['items']), 2)

    # ------------------------------------------------------------- TEST 2
    def test_bank_income_posts_to_bank_account(self):
        resp = self.client.post(
            '/api/income/transactions/',
            self._income_payload(amount='2500', method='Bank', reference='REF-B1'),
            format='json',
        )
        self.assertEqual(resp.status_code, 201, resp.content)
        tx = IncomeTransaction.objects.get(pk=resp.data['id'])
        items = tx.voucher.items.all()
        dr = [i for i in items if i.debit > 0][0]
        self.assertEqual(dr.account, self.bank_asset)       # Dr Bank Accounts
        self.assertEqual(dr.debit, Decimal('2500.00'))

    # ------------------------------------------------------------- TEST 3
    def test_fee_payment_creates_single_system_income(self):
        student = Student.objects.create(
            admission_no='ADM-100', first_name='Ram', last_name='Sharma',
            current_class=self.classroom, academic_year=self.ay,
        )
        fee_head = FeeHead.objects.create(name='Tuition', code='TUITION', condition='monthly')
        invoice = Invoice.objects.create(
            student=student, academic_year=self.ay, invoice_no='INV-100',
            issue_date='2026-01-01', due_date='2026-01-15',
        )
        payment = Payment.objects.create(
            student=student, academic_year=self.ay, date='2026-01-05',
            date_bs='2079-09-21', amount=Decimal('1200.00'),
            payment_mode='cash',
        )
        PaymentItem.objects.create(
            payment=payment, invoice=invoice, fee_head=fee_head,
            amount=Decimal('1200.00'),
        )

        tx = record_fee_payment_income(payment, user=self.admin)
        self.assertIsNotNone(tx)
        self.assertEqual(tx.source, 'system')
        self.assertTrue(tx.is_system_generated)
        self.assertEqual(tx.status, 'Posted')
        self.assertEqual(tx.payment_id, payment.id)
        self.assertEqual(tx.total_amount, Decimal('1200.00'))

        # Idempotent: a second call must NOT create a duplicate income
        again = record_fee_payment_income(payment, user=self.admin)
        self.assertEqual(again.id, tx.id)
        self.assertEqual(IncomeTransaction.objects.filter(payment=payment).count(), 1)

        # Voucher credits the mapped fee income account
        items = tx.voucher.items.all()
        cr = [i for i in items if i.credit > 0]
        self.assertEqual(len(cr), 1)
        self.assertEqual(cr[0].account, self.tuition)

    # ------------------------------------------------------------- TEST 4
    def test_duplicate_reference_number_rejected(self):
        r1 = self.client.post('/api/income/transactions/', self._income_payload(), format='json')
        self.assertEqual(r1.status_code, 201, r1.content)
        r2 = self.client.post(
            '/api/income/transactions/', self._income_payload(reference='REF-001'), format='json'
        )
        self.assertEqual(r2.status_code, 400, r2.content)
        self.assertIn('already exists', str(r2.data))

    # ------------------------------------------------------------- TEST 5
    def test_posted_income_is_reversed_not_deleted(self):
        resp = self.client.post('/api/income/transactions/', self._income_payload(), format='json')
        tx = IncomeTransaction.objects.get(pk=resp.data['id'])
        original_voucher = tx.voucher

        rev = self.client.post(
            f'/api/income/transactions/{tx.id}/reverse/',
            {'reason': 'Wrong entry'}, format='json',
        )
        self.assertEqual(rev.status_code, 200, rev.content)
        tx.refresh_from_db()
        self.assertEqual(tx.status, 'Reversed')
        self.assertIsNotNone(tx.reversal_voucher)
        self.assertEqual(tx.reversal_voucher.status, 'Posted')
        original_voucher.refresh_from_db()
        self.assertEqual(original_voucher.status, 'Cancelled')

        # Direct delete is blocked
        d = self.client.delete(f'/api/income/transactions/{tx.id}/')
        self.assertEqual(d.status_code, 400)

    # ------------------------------------------------------------- TEST 6
    def test_closed_fiscal_year_blocks_income(self):
        self.fy.is_closed = True
        self.fy.save()
        resp = self.client.post('/api/income/transactions/', self._income_payload(), format='json')
        self.assertEqual(resp.status_code, 400, resp.content)
        self.assertIn('closed', str(resp.data['detail']).lower())

        # Reopen, create, close, then try to post a pending income -> blocked
        self.fy.is_closed = False
        self.fy.save()
        r = self.client.post(
            '/api/income/transactions/', self._income_payload(status='Pending'), format='json'
        )
        self.assertEqual(r.status_code, 201, r.content)
        self.fy.is_closed = True
        self.fy.save()
        p = self.client.post(f"/api/income/transactions/{r.data['id']}/post/", format='json')
        self.assertEqual(p.status_code, 400, p.content)
        self.assertIn('closed', str(p.data['detail']).lower())

    # ------------------------------------------------------------- TEST 7
    def test_taxable_income_posts_vat_payable_credit(self):
        resp = self.client.post(
            '/api/income/transactions/',
            self._income_payload(category=self.tax_cat, amount='1000',
                                 reference='REF-TAX', status='Pending'),
            format='json',
        )
        self.assertEqual(resp.status_code, 201, resp.content)
        tx = IncomeTransaction.objects.get(pk=resp.data['id'])
        # amount is the taxable base: 13% VAT on 1000 -> tax 130, total 1130
        self.assertEqual(tx.taxable_amount, Decimal('1000.00'))
        self.assertEqual(tx.tax_amount, Decimal('130.00'))
        self.assertEqual(tx.total_amount, Decimal('1130.00'))

        post = self.client.post(f'/api/income/transactions/{tx.id}/post/', format='json')
        self.assertEqual(post.status_code, 200, post.content)
        items = tx.voucher.items.all()
        self.assertEqual(items.count(), 3)
        vat_acc = ChartOfAccount.objects.filter(name__icontains='VAT').first()
        self.assertIsNotNone(vat_acc)
        # VAT account must NOT be the seeded 'Bank Loan' (22100)
        self.assertNotEqual(vat_acc.code, '22100')
        vat_credit = [i for i in items if i.credit > 0 and i.account == vat_acc]
        self.assertEqual(len(vat_credit), 1)
        self.assertEqual(vat_credit[0].credit, Decimal('130.00'))

    # ------------------------------------------------------------- TEST 8
    def test_unauthorized_user_cannot_approve(self):
        r = self.client.post(
            '/api/income/transactions/', self._income_payload(status='Pending'), format='json'
        )
        self.assertEqual(r.status_code, 201, r.content)
        self.client.force_authenticate(self.teacher)
        a = self.client.post(f"/api/income/transactions/{r.data['id']}/approve/", format='json')
        self.assertEqual(a.status_code, 403)

    # ------------------------------------------------------------- TEST 9
    def test_posted_income_cannot_be_edited(self):
        resp = self.client.post('/api/income/transactions/', self._income_payload(), format='json')
        tx = IncomeTransaction.objects.get(pk=resp.data['id'])
        e = self.client.patch(
            f'/api/income/transactions/{tx.id}/',
            {'title': 'Hacked title'}, format='json',
        )
        self.assertEqual(e.status_code, 400, e.content)
        self.assertIn('draft/pending', str(e.data['detail']).lower())

    # ------------------------------------------------------------- TEST 10
    def test_receipt_returns_centralized_signatures(self):
        SchoolProfile.objects.create(
            name='Test School', accountant_name='Accountant A',
            principal_name='Principal B', receipt_footer='Thank you',
        )
        resp = self.client.post('/api/income/transactions/', self._income_payload(), format='json')
        tx = IncomeTransaction.objects.get(pk=resp.data['id'])
        receipt = self.client.get(f'/api/income/transactions/{tx.id}/receipt/')
        self.assertEqual(receipt.status_code, 200)
        self.assertEqual(receipt.data['school']['name'], 'Test School')
        self.assertEqual(receipt.data['school']['accountant_name'], 'Accountant A')
        self.assertEqual(receipt.data['school']['principal_name'], 'Principal B')

    def test_approve_then_post_workflow(self):
        r = self.client.post(
            '/api/income/transactions/', self._income_payload(status='Draft'), format='json'
        )
        self.assertEqual(r.status_code, 201, r.content)
        tx_id = r.data['id']
        app = self.client.post(f'/api/income/transactions/{tx_id}/approve/', format='json')
        self.assertEqual(app.status_code, 200, app.content)
        tx = IncomeTransaction.objects.get(pk=tx_id)
        self.assertEqual(tx.status, 'Approved')
        self.assertEqual(tx.approved_by, self.admin)
        p = self.client.post(f'/api/income/transactions/{tx_id}/post/', format='json')
        self.assertEqual(p.status_code, 200, p.content)
        tx.refresh_from_db()
        self.assertEqual(tx.status, 'Posted')
        self.assertEqual(tx.voucher.status, 'Posted')