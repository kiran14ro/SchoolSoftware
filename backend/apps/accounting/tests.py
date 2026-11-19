from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounting.models import ChartOfAccount, DocumentSequence, LedgerReport, Voucher
from apps.accounting.services import next_voucher_no

User = get_user_model()


class AccountingTestCase(TestCase):

    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            username='testadmin', password='testpass123', role='ADMIN'
        )
        self.client.force_authenticate(self.user)

        self.cash = ChartOfAccount.objects.create(
            name='Cash in Hand', code='1001', account_type='Asset'
        )
        self.fee_income = ChartOfAccount.objects.create(
            name='Fee Income', code='4001', account_type='Income'
        )
        self.group = ChartOfAccount.objects.create(
            name='Group Head', code='0001', account_type='Asset', is_group=True
        )
        self.inactive = ChartOfAccount.objects.create(
            name='Closed Account', code='1002', account_type='Asset', is_active=False
        )

    def _voucher_payload(self, debit=100, credit=100):
        return {
            'voucher_type': 'Receipt',
            'date': '2026-01-01',
            'description': 'Test voucher',
            'items': [
                {'account': self.cash.id, 'debit': str(debit), 'credit': '0.00', 'narration': 'Dr'},
                {'account': self.fee_income.id, 'debit': '0.00', 'credit': str(credit), 'narration': 'Cr'},
            ],
        }

    def _create_posted_voucher(self):
        resp = self.client.post('/api/accounting/vouchers/', self._voucher_payload(), format='json')
        self.assertEqual(resp.status_code, 201, resp.content)
        voucher = Voucher.objects.get(pk=resp.data['id'])
        post_resp = self.client.post(f'/api/accounting/vouchers/{voucher.id}/post_voucher/', format='json')
        self.assertEqual(post_resp.status_code, 200, post_resp.content)
        voucher.refresh_from_db()
        return voucher

    def test_unbalanced_voucher_is_rejected(self):
        resp = self.client.post(
            '/api/accounting/vouchers/', self._voucher_payload(debit=100, credit=90), format='json'
        )
        self.assertEqual(resp.status_code, 400)

    def test_voucher_must_have_two_sides(self):
        payload = {
            'voucher_type': 'Journal',
            'date': '2026-01-01',
            'items': [
                {'account': self.cash.id, 'debit': '0.00', 'credit': '0.00'},
            ],
        }
        resp = self.client.post('/api/accounting/vouchers/', payload, format='json')
        self.assertEqual(resp.status_code, 400)

    def test_negative_amount_is_rejected(self):
        payload = self._voucher_payload()
        payload['items'][0]['debit'] = '-10.00'
        resp = self.client.post('/api/accounting/vouchers/', payload, format='json')
        self.assertEqual(resp.status_code, 400)

    def test_group_account_cannot_be_posted(self):
        payload = {
            'voucher_type': 'Journal',
            'date': '2026-01-01',
            'items': [
                {'account': self.group.id, 'debit': '100.00', 'credit': '0.00'},
                {'account': self.fee_income.id, 'debit': '0.00', 'credit': '100.00'},
            ],
        }
        resp = self.client.post('/api/accounting/vouchers/', payload, format='json')
        self.assertEqual(resp.status_code, 400)

    def test_inactive_account_cannot_be_posted(self):
        payload = {
            'voucher_type': 'Journal',
            'date': '2026-01-01',
            'items': [
                {'account': self.inactive.id, 'debit': '100.00', 'credit': '0.00'},
                {'account': self.fee_income.id, 'debit': '0.00', 'credit': '100.00'},
            ],
        }
        resp = self.client.post('/api/accounting/vouchers/', payload, format='json')
        self.assertEqual(resp.status_code, 400)

    def test_balanced_voucher_posts_and_updates_ledger(self):
        voucher = self._create_posted_voucher()
        self.assertEqual(voucher.status, 'Posted')
        self.assertEqual(voucher.total_amount, Decimal('100.00'))

        report = LedgerReport.objects.get(account=self.cash, fiscal_year=None)
        self.assertEqual(report.total_debit, Decimal('100.00'))
        self.assertEqual(report.closing_balance, Decimal('100.00'))

    def test_posted_voucher_cannot_be_deleted(self):
        voucher = self._create_posted_voucher()
        resp = self.client.delete(f'/api/accounting/vouchers/{voucher.id}/')
        self.assertEqual(resp.status_code, 400)

    def test_posted_voucher_cannot_be_edited(self):
        voucher = self._create_posted_voucher()
        resp = self.client.patch(
            f'/api/accounting/vouchers/{voucher.id}/',
            {'description': 'changed'}, format='json',
        )
        self.assertEqual(resp.status_code, 400)

    def test_draft_voucher_can_be_deleted(self):
        resp = self.client.post('/api/accounting/vouchers/', self._voucher_payload(), format='json')
        voucher = Voucher.objects.get(pk=resp.data['id'])
        del_resp = self.client.delete(f'/api/accounting/vouchers/{voucher.id}/')
        self.assertEqual(del_resp.status_code, 204)

    def test_reverse_voucher_creates_reversal_and_cancels_original(self):
        voucher = self._create_posted_voucher()
        reverse_resp = self.client.post(f'/api/accounting/vouchers/{voucher.id}/reverse/', format='json')
        self.assertEqual(reverse_resp.status_code, 200, reverse_resp.content)

        voucher.refresh_from_db()
        self.assertEqual(voucher.status, 'Cancelled')

        reversal = Voucher.objects.filter(description__icontains='Reversal').first()
        self.assertIsNotNone(reversal)
        self.assertEqual(reversal.status, 'Posted')
        self.assertEqual(reversal.items.count(), 2)
        dr_item = reversal.items.get(account=self.fee_income)
        self.assertEqual(dr_item.debit, Decimal('100.00'))
        cr_item = reversal.items.get(account=self.cash)
        self.assertEqual(cr_item.credit, Decimal('100.00'))

    def test_voucher_numbers_are_sequential(self):
        v1 = Voucher.objects.create(voucher_type='Journal', date='2026-01-01')
        v2 = Voucher.objects.create(voucher_type='Journal', date='2026-01-01')
        self.assertNotEqual(v1.voucher_no, v2.voucher_no)

    def test_next_voucher_no_advances_sequence(self):
        first = next_voucher_no()
        second = next_voucher_no()
        self.assertNotEqual(first, second)

    def test_account_used_in_voucher_cannot_be_deleted(self):
        self._create_posted_voucher()
        resp = self.client.delete(f'/api/accounting/chart-of-accounts/{self.cash.id}/')
        self.assertEqual(resp.status_code, 400)

    def test_group_account_with_children_cannot_be_deleted(self):
        child = ChartOfAccount.objects.create(
            name='Child', code='1003', account_type='Asset', parent=self.group
        )
        resp = self.client.delete(f'/api/accounting/chart-of-accounts/{self.group.id}/')
        self.assertEqual(resp.status_code, 400)

    def test_opening_balance_protected_after_posting(self):
        self._create_posted_voucher()
        resp = self.client.patch(
            f'/api/accounting/chart-of-accounts/{self.cash.id}/',
            {'opening_balance': '500.00'}, format='json',
        )
        self.assertEqual(resp.status_code, 400)

    def test_document_sequence_persisted(self):
        Voucher.objects.create(voucher_type='Journal', date='2026-01-01')
        seq = DocumentSequence.objects.get(name='voucher')
        self.assertGreaterEqual(seq.last_value, 1)
