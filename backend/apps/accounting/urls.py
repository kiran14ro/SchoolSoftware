from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    AccountSeedViewSet,
    BankAccountViewSet,
    BankReconciliationViewSet,
    ChartOfAccountViewSet,
    LedgerReportViewSet,
    VoucherItemViewSet,
    VoucherViewSet,
    TrialBalanceView,
    IncomeStatementView,
    BalanceSheetView,
    CashBookView,
    BankBookView,
)

router = DefaultRouter()
router.register(r'chart-of-accounts', ChartOfAccountViewSet, basename='chartofaccount')
router.register(r'vouchers', VoucherViewSet, basename='voucher')
router.register(r'voucher-items', VoucherItemViewSet, basename='voucheritem')
router.register(r'ledger-reports', LedgerReportViewSet, basename='ledgerreport')
router.register(r'bank-reconciliations', BankReconciliationViewSet, basename='bankreconciliation')
router.register(r'account-seeds', AccountSeedViewSet, basename='accountseed')
router.register(r'bank-accounts', BankAccountViewSet, basename='bankaccount')

urlpatterns = [
    path('', include(router.urls)),
    # Aliases for frontend compatibility
    path('accounts/', ChartOfAccountViewSet.as_view({'get': 'list', 'post': 'create'}), name='accounts-list'),
    path('accounts/<int:pk>/', ChartOfAccountViewSet.as_view({'get': 'retrieve', 'put': 'update', 'patch': 'partial_update', 'delete': 'destroy'}), name='accounts-detail'),
    path('ledger/', LedgerReportViewSet.as_view({'get': 'list'}), name='ledger-list'),
    path('bank-reconciliation/', BankReconciliationViewSet.as_view({'get': 'list', 'post': 'create'}), name='bank-reconciliation-list'),
    path('bank-reconciliation/<int:pk>/', BankReconciliationViewSet.as_view({'get': 'retrieve', 'put': 'update', 'delete': 'destroy'}), name='bank-reconciliation-detail'),
    # Financial Reports
    path('reports/trial-balance/', TrialBalanceView.as_view(), name='trial-balance'),
    path('reports/income-statement/', IncomeStatementView.as_view(), name='income-statement'),
    path('reports/balance-sheet/', BalanceSheetView.as_view(), name='balance-sheet'),
    path('reports/cash-book/', CashBookView.as_view(), name='cash-book'),
    path('reports/bank-book/', BankBookView.as_view(), name='bank-book'),
]
