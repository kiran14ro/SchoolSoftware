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
    queryset = Voucher.objects.all()
    filterset_fields = ['voucher_type', 'status', 'date', 'fiscal_year']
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
    permission_classes = [IsAuthenticated]

    def get(self, request):
        fiscal_year_id = request.query_params.get('fiscal_year')
        if not fiscal_year_id:
            from apps.school.models import FiscalYear
            current_fy = FiscalYear.objects.filter(is_current=True).first()
            if current_fy:
                fiscal_year_id = current_fy.id
        income_accounts = ChartOfAccount.objects.filter(
            account_type='Income', is_group=False, is_active=True
        )
        expense_accounts = ChartOfAccount.objects.filter(
            account_type='Expense', is_group=False, is_active=True
        )

        def get_total(accounts):
            total = Decimal('0.00')
            for acc in accounts:
                filters = Q(account=acc, voucher__status='Posted')
                if fiscal_year_id:
                    filters &= Q(voucher__fiscal_year_id=fiscal_year_id)
                agg = VoucherItem.objects.filter(filters).aggregate(
                    d=Sum('debit'), c=Sum('credit')
                )
                debit = agg['d'] or Decimal('0.00')
                credit = agg['c'] or Decimal('0.00')
                total += credit - debit + acc.opening_balance
            return total

        total_income = get_total(income_accounts)
        total_expense = get_total(expense_accounts)
        net_profit = total_income - total_expense

        return Response({
            'total_income': str(total_income),
            'total_expense': str(total_expense),
            'gross_profit': str(total_income - total_expense),
            'net_profit': str(net_profit),
            'status': 'Profit' if net_profit >= 0 else 'Loss',
        })


class BalanceSheetView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        fiscal_year_id = request.query_params.get('fiscal_year')
        if not fiscal_year_id:
            from apps.school.models import FiscalYear
            current_fy = FiscalYear.objects.filter(is_current=True).first()
            if current_fy:
                fiscal_year_id = current_fy.id

        def get_balance(account_type):
            accounts = ChartOfAccount.objects.filter(
                account_type=account_type, is_group=False, is_active=True
            )
            total = Decimal('0.00')
            for acc in accounts:
                filters = Q(account=acc, voucher__status='Posted')
                if fiscal_year_id:
                    filters &= Q(voucher__fiscal_year_id=fiscal_year_id)
                agg = VoucherItem.objects.filter(filters).aggregate(
                    d=Sum('debit'), c=Sum('credit')
                )
                debit = agg['d'] or Decimal('0.00')
                credit = agg['c'] or Decimal('0.00')
                if account_type in ('Asset', 'Expense'):
                    total += debit - credit + acc.opening_balance
                else:
                    total += credit - debit + acc.opening_balance
            return total

        total_assets = get_balance('Asset')
        total_liabilities = get_balance('Liability')
        total_equity = get_balance('Equity')

        return Response({
            'total_assets': str(total_assets),
            'total_liabilities': str(total_liabilities),
            'total_equity': str(total_equity),
            'total_liabilities_equity': str(total_liabilities + total_equity),
        })
