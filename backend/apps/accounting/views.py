from decimal import Decimal

from django.db import transaction
from django.db.models import Sum, Q
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated

from .models import (
    AccountSeed,
    BankAccount,
    BankReconciliation,
    ChartOfAccount,
    LedgerReport,
    Voucher,
    VoucherItem,
)
from .serializers import (
    AccountSeedSerializer,
    BankAccountSerializer,
    BankReconciliationSerializer,
    ChartOfAccountSerializer,
    LedgerReportSerializer,
    VoucherItemSerializer,
    VoucherSerializer,
    VoucherWriteSerializer,
)
from .services import VoucherValidationError, post_voucher, reverse_voucher


class ChartOfAccountViewSet(viewsets.ModelViewSet):
    queryset = ChartOfAccount.objects.all()
    serializer_class = ChartOfAccountSerializer
    filterset_fields = ['account_type', 'is_group', 'is_active', 'parent']
    search_fields = ['name', 'code']
    ordering_fields = ['code', 'name']

    def perform_destroy(self, instance):
        if instance.children.exists():
            raise ValidationError(
                f'Account "{instance.name}" has child accounts. Remove them first.'
            )
        if VoucherItem.objects.filter(account=instance).exists():
            raise ValidationError(
                f'Account "{instance.name}" is used in vouchers and cannot be deleted. Deactivate it instead.'
            )
        if LedgerReport.objects.filter(account=instance).exists() or \
           BankReconciliation.objects.filter(account=instance).exists():
            raise ValidationError(
                f'Account "{instance.name}" has ledger/reconciliation history and cannot be deleted.'
            )
        instance.delete()

    def perform_update(self, serializer):
        instance = self.get_object()
        new_opening = serializer.validated_data.get('opening_balance')
        has_posted_history = VoucherItem.objects.filter(
            account=instance, voucher__status='Posted'
        ).exists()
        if new_opening is not None and new_opening != instance.opening_balance and has_posted_history:
            raise ValidationError(
                'Opening balance cannot be changed once vouchers have been posted for this account.'
            )
        serializer.save()


class VoucherViewSet(viewsets.ModelViewSet):
    queryset = Voucher.objects.select_related('created_by', 'approved_by').prefetch_related('items__account').all()
    filterset_fields = ['voucher_type', 'status', 'date', 'date_bs', 'fiscal_year']
    search_fields = ['voucher_no', 'description', 'ref_no']
    ordering_fields = ['date', 'created_at', 'voucher_no']

    def get_serializer_class(self):
        if self.action in ('create', 'update', 'partial_update'):
            return VoucherWriteSerializer
        return VoucherSerializer

    def perform_update(self, serializer):
        instance = self.get_object()
        if instance.status != 'Draft':
            raise ValidationError('Only draft vouchers can be edited.')
        serializer.save()

    def perform_destroy(self, instance):
        if instance.status != 'Draft':
            raise ValidationError(
                'Posted/cancelled vouchers cannot be deleted. Use the reverse action instead.'
            )
        instance.delete()

    @transaction.atomic
    @action(detail=True, methods=['post'])
    def post_voucher(self, request, pk=None):
        from config.permissions import require_roles
        require_roles(request, 'ADMIN', 'ACCOUNTANT')
        voucher = self.get_object()
        if voucher.status == 'Posted':
            return Response(
                {'detail': 'Voucher is already posted.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if voucher.status == 'Cancelled':
            return Response(
                {'detail': 'Cannot post a cancelled voucher.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            post_voucher(voucher, approved_by=request.user)
        except VoucherValidationError as exc:
            return Response(
                {'detail': str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer = self.get_serializer(voucher)
        return Response(serializer.data)

    @transaction.atomic
    @action(detail=True, methods=['post'])
    def reverse(self, request, pk=None):
        from config.permissions import require_roles
        require_roles(request, 'ADMIN', 'ACCOUNTANT')
        voucher = self.get_object()
        try:
            reversal = reverse_voucher(voucher, created_by=request.user)
        except VoucherValidationError as exc:
            return Response(
                {'detail': str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response({
            'detail': f'Voucher {voucher.voucher_no} reversed.',
            'reversal': self.get_serializer(reversal).data,
        })


class VoucherItemViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = VoucherItem.objects.all()
    serializer_class = VoucherItemSerializer
    filterset_fields = ['voucher', 'account', 'student']
    ordering_fields = ['id']


class LedgerReportViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = LedgerReport.objects.all()
    serializer_class = LedgerReportSerializer
    filterset_fields = ['account', 'fiscal_year']
    ordering_fields = ['account', 'closing_balance']


class BankReconciliationViewSet(viewsets.ModelViewSet):
    queryset = BankReconciliation.objects.all()
    serializer_class = BankReconciliationSerializer
    filterset_fields = ['account', 'is_reconciled']
    ordering_fields = ['-statement_date']


class BankAccountViewSet(viewsets.ModelViewSet):
    queryset = BankAccount.objects.all()
    serializer_class = BankAccountSerializer
    filterset_fields = ['account_type', 'is_active']
    search_fields = ['bank_name', 'account_name', 'account_no']


class AccountSeedViewSet(viewsets.ModelViewSet):
    queryset = AccountSeed.objects.all()
    serializer_class = AccountSeedSerializer


class TrialBalanceView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        fiscal_year_id = request.query_params.get('fiscal_year')
        if not fiscal_year_id:
            from apps.school.models import FiscalYear
            current_fy = FiscalYear.objects.filter(is_current=True).first()
            if current_fy:
                fiscal_year_id = current_fy.id
        if fiscal_year_id:
            try:
                fiscal_year_id = int(fiscal_year_id)
            except (TypeError, ValueError):
                raise ValidationError({'fiscal_year': 'Must be a numeric ID.'})
        accounts = ChartOfAccount.objects.filter(is_group=False, is_active=True)
        if fiscal_year_id:
            accounts = accounts.filter(ledger_entries__fiscal_year_id=fiscal_year_id)

        data = []
        total_debit = Decimal('0.00')
        total_credit = Decimal('0.00')

        for account in accounts:
            aggregates = VoucherItem.objects.filter(
                account=account, voucher__status='Posted'
            )
            if fiscal_year_id:
                aggregates = aggregates.filter(voucher__fiscal_year_id=fiscal_year_id)

            debit_total = aggregates.aggregate(s=Sum('debit'))['s'] or Decimal('0.00')
            credit_total = aggregates.aggregate(s=Sum('credit'))['s'] or Decimal('0.00')

            if debit_total == credit_total == 0 and account.opening_balance == 0:
                continue

            balance = debit_total - credit_total + account.opening_balance

            if account.account_type in ('Asset', 'Expense'):
                balance_debit = balance if balance > 0 else Decimal('0.00')
                balance_credit = abs(balance) if balance < 0 else Decimal('0.00')
            else:
                balance_credit = balance if balance > 0 else Decimal('0.00')
                balance_debit = abs(balance) if balance < 0 else Decimal('0.00')

            total_debit += balance_debit
            total_credit += balance_credit

            data.append({
                'account_code': account.code,
                'account_name': account.name,
                'account_type': account.account_type,
                'debit': str(balance_debit),
                'credit': str(balance_credit),
            })

        return Response({
            'accounts': data,
            'total_debit': str(total_debit),
            'total_credit': str(total_credit),
        })


class IncomeStatementView(APIView):
    """Voucher-based profit & loss with account breakdowns for the running FY."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        fiscal_year_id = request.query_params.get('fiscal_year')
        if not fiscal_year_id:
            from apps.school.models import FiscalYear
            current_fy = FiscalYear.objects.filter(is_current=True).first()
            if current_fy:
                fiscal_year_id = current_fy.id

        p = request.query_params
        from_date = p.get('from_date') or p.get('date_from')
        to_date = p.get('to_date') or p.get('date_to')
        date_bs_from = p.get('date_bs_from')
        date_bs_to = p.get('date_bs_to')

        def breakdown(account_type):
            rows = []
            total = Decimal('0.00')
            accounts = ChartOfAccount.objects.filter(
                account_type=account_type, is_group=False, is_active=True
            )
            for acc in accounts:
                filters = Q(account=acc, voucher__status='Posted')
                if fiscal_year_id:
                    filters &= Q(voucher__fiscal_year_id=fiscal_year_id)
                if from_date:
                    filters &= Q(voucher__date__gte=from_date)
                if to_date:
                    filters &= Q(voucher__date__lte=to_date)
                if date_bs_from:
                    filters &= Q(voucher__date_bs__gte=date_bs_from)
                if date_bs_to:
                    filters &= Q(voucher__date_bs__lte=date_bs_to)
                agg = VoucherItem.objects.filter(filters).aggregate(
                    d=Sum('debit'), c=Sum('credit')
                )
                debit = agg['d'] or Decimal('0.00')
                credit = agg['c'] or Decimal('0.00')
                amount = credit - debit + acc.opening_balance
                if abs(amount) < Decimal('0.005'):
                    continue
                rows.append({
                    'code': acc.code,
                    'name': acc.name,
                    'total': str(amount),
                })
                total += amount
            return rows, total

        income_rows, total_income = breakdown('Income')
        expense_rows, total_expense = breakdown('Expense')
        net_profit = total_income - total_expense

        return Response({
            'income': income_rows,
            'expenses': expense_rows,
            'total_income': str(total_income),
            'total_expense': str(total_expense),
            'gross_profit': str(net_profit),
            'net_profit': str(net_profit),
            'status': 'Profit' if net_profit >= 0 else 'Loss',
        })


class BalanceSheetView(APIView):
    """Balance sheet with account-level groups for the running fiscal year."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        fiscal_year_id = request.query_params.get('fiscal_year')
        if not fiscal_year_id:
            from apps.school.models import FiscalYear
            current_fy = FiscalYear.objects.filter(is_current=True).first()
            if current_fy:
                fiscal_year_id = current_fy.id

        def net_balance(account, account_type):
            filters = Q(account=account, voucher__status='Posted')
            if fiscal_year_id:
                filters &= Q(voucher__fiscal_year_id=fiscal_year_id)
            agg = VoucherItem.objects.filter(filters).aggregate(
                d=Sum('debit'), c=Sum('credit')
            )
            debit = agg['d'] or Decimal('0.00')
            credit = agg['c'] or Decimal('0.00')
            if account_type in ('Asset', 'Expense'):
                return debit - credit + account.opening_balance
            return credit - debit + account.opening_balance

        def groups_for(account_type):
            rows = []
            total = Decimal('0.00')
            accounts = ChartOfAccount.objects.filter(
                account_type=account_type, is_group=False, is_active=True
            )
            for acc in accounts:
                amount = net_balance(acc, account_type)
                # Opening-balance-only accounts must still appear on the sheet.
                if abs(amount) < Decimal('0.005'):
                    continue
                rows.append({
                    'code': acc.code,
                    'name': acc.name,
                    'amount': str(amount),
                })
                total += amount
            return rows, total

        asset_rows, total_assets = groups_for('Asset')
        liability_rows, total_liabilities = groups_for('Liability')
        equity_rows, total_equity_base = groups_for('Equity')

        total_income = sum(
            (net_balance(acc, 'Income') for acc in ChartOfAccount.objects.filter(
                account_type='Income', is_group=False, is_active=True
            )),
            Decimal('0.00'),
        )
        total_expense = sum(
            (net_balance(acc, 'Expense') for acc in ChartOfAccount.objects.filter(
                account_type='Expense', is_group=False, is_active=True
            )),
            Decimal('0.00'),
        )
        current_profit = total_income - total_expense
        if abs(current_profit) >= Decimal('0.005'):
            equity_rows.append({
                'code': 'RE',
                'name': 'Current Period Profit / (Loss)',
                'amount': str(current_profit),
            })
        total_equity = total_equity_base + current_profit

        return Response({
            'assets': asset_rows,
            'liabilities': liability_rows,
            'equity': equity_rows,
            'current_profit': str(current_profit),
            'total_assets': str(total_assets),
            'total_liabilities': str(total_liabilities),
            'total_equity': str(total_equity),
            'total_liabilities_equity': str(total_liabilities + total_equity),
            'status': 'Balanced' if abs(total_assets - (total_liabilities + total_equity)) < Decimal('0.01') else 'Check',
        })


class CashBookView(APIView):
    """Cash Book report: chronological cash receipts/payments with running balance."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        from django.db.models import Sum, Q, F
        from datetime import datetime

        account_id = request.query_params.get('account')
        fiscal_year_id = request.query_params.get('fiscal_year')
        date_from = request.query_params.get('date_from') or request.query_params.get('from_date')
        date_to = request.query_params.get('date_to') or request.query_params.get('to_date')
        search = (request.query_params.get('search') or '').strip()

        cash_accounts = ChartOfAccount.objects.filter(
            is_group=False, is_active=True, account_type='Asset'
        ).filter(Q(name__icontains='cash') | Q(code__startswith='1.1.1') | Q(code__startswith='111') | Q(code__startswith='112'))
        if account_id:
            cash_accounts = cash_accounts.filter(id=account_id)
        cash_ids = list(cash_accounts.values_list('id', flat=True))
        if not cash_ids:
            # fallback: all asset accounts named cash
            cash_accounts = ChartOfAccount.objects.filter(is_group=False, is_active=True, name__icontains='cash')
            cash_ids = list(cash_accounts.values_list('id', flat=True))

        def parse_date(v):
            if not v:
                return None
            for fmt in ('%Y-%m-%d', '%Y/%m/%d'):
                try:
                    return datetime.strptime(v[:10], fmt).date()
                except Exception:
                    pass
            return None
        df = parse_date(date_from)
        dt = parse_date(date_to)

        base = VoucherItem.objects.filter(
            account_id__in=cash_ids, voucher__status='Posted'
        ).select_related('voucher', 'account', 'student')

        if fiscal_year_id:
            base = base.filter(voucher__fiscal_year_id=fiscal_year_id)

        # Opening balance: account opening + posted cash movements before date_from
        opening = sum((a.opening_balance or Decimal('0.00')) for a in cash_accounts)
        if df:
            before = base.filter(voucher__date__lt=df)
            agg = before.aggregate(d=Sum('debit'), c=Sum('credit'))
            opening += (agg['d'] or Decimal('0.00')) - (agg['c'] or Decimal('0.00'))

        qs = base
        if df:
            qs = qs.filter(voucher__date__gte=df)
        if dt:
            qs = qs.filter(voucher__date__lte=dt)
        if search:
            qs = qs.filter(
                Q(voucher__voucher_no__icontains=search) |
                Q(voucher__description__icontains=search) |
                Q(voucher__ref_no__icontains=search) |
                Q(narration__icontains=search) |
                Q(account__name__icontains=search)
            )

        qs = qs.order_by('voucher__date', 'voucher__created_at', 'id')

        rows = []
        running = opening
        total_in = Decimal('0.00')
        total_out = Decimal('0.00')
        for item in qs:
            debit = item.debit or Decimal('0.00')
            credit = item.credit or Decimal('0.00')
            running += debit - credit
            total_in += debit
            total_out += credit
            v = item.voucher
            contra = list(v.items.exclude(account_id=item.account_id).select_related('account').values_list('account__name', flat=True)[:3])
            rows.append({
                'id': item.id,
                'date': v.date,
                'date_bs': v.date_bs,
                'voucher_no': v.voucher_no,
                'voucher_type': v.voucher_type,
                'ref_no': v.ref_no,
                'description': v.description,
                'narration': item.narration,
                'account_name': item.account.name,
                'account_code': item.account.code,
                'contra_accounts': ', '.join([c for c in contra if c]),
                'cash_in': str(debit),
                'cash_out': str(credit),
                'running_balance': str(running),
            })

        closing = opening + total_in - total_out
        return Response({
            'summary': {
                'opening_balance': str(opening),
                'total_cash_in': str(total_in),
                'total_cash_out': str(total_out),
                'closing_balance': str(closing),
                'entry_count': len(rows),
            },
            'accounts': list(cash_accounts.values('id', 'code', 'name')),
            'rows': rows,
        })


class BankBookView(APIView):
    """Bank Book report: chronological bank receipts/payments with running balance."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        from datetime import datetime

        account_id = request.query_params.get('account')
        fiscal_year_id = request.query_params.get('fiscal_year')
        date_from = request.query_params.get('date_from') or request.query_params.get('from_date')
        date_to = request.query_params.get('date_to') or request.query_params.get('to_date')
        search = (request.query_params.get('search') or '').strip()

        # Bank accounts are Asset accounts whose name/code mentions bank.
        bank_accounts = ChartOfAccount.objects.filter(
            is_group=False, is_active=True, account_type='Asset'
        ).filter(Q(name__icontains='bank') | Q(code__icontains='bank'))
        if account_id:
            bank_accounts = bank_accounts.filter(id=account_id)
        bank_ids = list(bank_accounts.values_list('id', flat=True))

        def parse_date(v):
            if not v:
                return None
            for fmt in ('%Y-%m-%d', '%Y/%m/%d'):
                try:
                    return datetime.strptime(v[:10], fmt).date()
                except Exception:
                    pass
            return None
        df = parse_date(date_from)
        dt = parse_date(date_to)

        base = VoucherItem.objects.filter(
            account_id__in=bank_ids, voucher__status='Posted'
        ).select_related('voucher', 'account', 'student')
        if fiscal_year_id:
            base = base.filter(voucher__fiscal_year_id=fiscal_year_id)

        opening = sum((a.opening_balance or Decimal('0.00')) for a in bank_accounts)
        if df:
            before = base.filter(voucher__date__lt=df)
            agg = before.aggregate(d=Sum('debit'), c=Sum('credit'))
            opening += (agg['d'] or Decimal('0.00')) - (agg['c'] or Decimal('0.00'))

        qs = base
        if df:
            qs = qs.filter(voucher__date__gte=df)
        if dt:
            qs = qs.filter(voucher__date__lte=dt)
        if search:
            qs = qs.filter(
                Q(voucher__voucher_no__icontains=search) |
                Q(voucher__description__icontains=search) |
                Q(voucher__ref_no__icontains=search) |
                Q(narration__icontains=search) |
                Q(account__name__icontains=search)
            )
        qs = qs.order_by('voucher__date', 'voucher__created_at', 'id')

        rows = []
        running = opening
        total_in = Decimal('0.00')
        total_out = Decimal('0.00')
        for item in qs:
            debit = item.debit or Decimal('0.00')
            credit = item.credit or Decimal('0.00')
            running += debit - credit
            total_in += debit
            total_out += credit
            v = item.voucher
            contra = list(
                v.items.exclude(account_id=item.account_id).select_related('account')
                .values_list('account__name', flat=True)[:3]
            )
            rows.append({
                'id': item.id,
                'date': v.date,
                'date_bs': v.date_bs,
                'voucher_no': v.voucher_no,
                'voucher_type': v.voucher_type,
                'ref_no': v.ref_no,
                'description': v.description,
                'narration': item.narration,
                'account_name': item.account.name,
                'account_code': item.account.code,
                'contra_accounts': ', '.join([c for c in contra if c]),
                'bank_in': str(debit),
                'bank_out': str(credit),
                'running_balance': str(running),
            })

        return Response({
            'summary': {
                'opening_balance': str(opening),
                'total_bank_in': str(total_in),
                'total_bank_out': str(total_out),
                'closing_balance': str(opening + total_in - total_out),
                'entry_count': len(rows),
            },
            'accounts': list(bank_accounts.values('id', 'code', 'name')),
            'rows': rows,
        })
