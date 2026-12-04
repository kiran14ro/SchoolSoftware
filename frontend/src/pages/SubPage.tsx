import React, { Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import GenericCRUDPage from '../components/GenericCRUDPage';
import { THEMES, Panel, EmptyState, LoadingState } from '../components/CuteUI';

const loading = (
  <div className="max-w-3xl mx-auto">
    <Panel><LoadingState theme={THEMES.sky} label="Loading page…" /></Panel>
  </div>
);

const LazyFeeInvoicePage = React.lazy(() => import('./FeeInvoicePage'));
const LazyStudentInvoiceDetailPage = React.lazy(() => import('./StudentInvoiceDetailPage'));
const LazyFeeReceiptPage = React.lazy(() => import('./FeeReceiptPage'));
const LazyPendingFeesPage = React.lazy(() => import('./PendingFeesPage'));
const LazyPartialPaymentPage = React.lazy(() => import('./PartialPaymentPage'));
const LazyAdvancePaymentPage = React.lazy(() => import('./AdvancePaymentPage'));
const LazyRefundPage = React.lazy(() => import('./RefundPage'));
const LazyDiscountPage = React.lazy(() => import('./DiscountPage'));
const LazyFinePage = React.lazy(() => import('./FinePage'));
const LazyDueListPage = React.lazy(() => import('./DueListPage'));
const LazyStudentLedgerPage = React.lazy(() => import('./StudentLedgerPage'));
const LazyDailyCollectionPage = React.lazy(() => import('./DailyCollectionPage'));
const LazyCancelReceiptPage = React.lazy(() => import('./CancelReceiptPage'));
const LazyReprintReceiptPage = React.lazy(() => import('./ReprintReceiptPage'));
const LazyPrintReceiptPage = React.lazy(() => import('./PrintReceiptPage'));
const LazyOnlinePaymentsPage = React.lazy(() => import('./OnlinePaymentsPage'));
const LazyClassFeePage = React.lazy(() => import('./ClassFeePage'));
const LazyTransportAllocationPage = React.lazy(() => import('./TransportAllocationPage'));
const LazyTransportSettingsPage = React.lazy(() => import('./TransportSettingsPage'));
const LazyTransportFeePage = React.lazy(() => import('./TransportFeePage'));
const LazyHostelAllocationPage = React.lazy(() => import('./HostelAllocationPage'));
const LazyHostelFeeSetupPage = React.lazy(() => import('./HostelFeeSetupPage'));
const LazyHostelOccupancyPage = React.lazy(() => import('./HostelOccupancyPage'));
const LazyFeeHeadsPage = React.lazy(() => import('./FeeHeadsPage'));
const LazyFeeStructurePage = React.lazy(() => import('./FeeStructurePage'));
const LazyScholarshipPage = React.lazy(() => import('./ScholarshipPage'));
const LazyFeeCollectionPage = React.lazy(() => import('./FeeCollectionPage'));
const LazyOtherIncomePage = React.lazy(() => import('./OtherIncomePage'));
const LazyIncomePage = React.lazy(() => import('./IncomePage'));
const LazyYearlyCollectionReportPage = React.lazy(() => import('./YearlyCollectionReportPage'));
const LazyIncomeReportPage = React.lazy(() => import('./IncomeReportPage'));
const LazyExpenseReportPage = React.lazy(() => import('./ExpenseReportPage'));
const LazyProfitLossReportPage = React.lazy(() => import('./ProfitLossReportPage'));
const LazyCashBookReportPage = React.lazy(() => import('./CashBookReportPage'));
const LazyClassWiseCollectionReportPage = React.lazy(() => import('./ClassWiseCollectionReportPage'));
const LazyDiscountReportPage = React.lazy(() => import('./DiscountReportPage'));
const LazyDonationPage = React.lazy(() => import('./DonationPage'));
const LazyAdmissionIncomePage = React.lazy(() => import('./AdmissionIncomePage'));
const LazyExpenseCategoriesPage = React.lazy(() => import('./ExpenseCategoriesPage'));
const LazySalarySetupPage = React.lazy(() => import('./SalarySetupPage'));
const LazyVoucherReportPage = React.lazy(() => import('./VoucherReportPage'));

const lazyPageMap: Record<string, React.LazyExoticComponent<any>> = {
  '/finance/fee-invoice': LazyFeeInvoicePage,
  '/finance/student-invoice-detail': LazyStudentInvoiceDetailPage,
  '/finance/fee-receipt': LazyFeeReceiptPage,
  '/finance/pending-fees': LazyPendingFeesPage,
  '/finance/partial-payment': LazyPartialPaymentPage,
  // Was feeCollectionConfig (a fee receipt list) — show the real gateway/transaction page.
  '/finance/online-payment-setup': LazyOnlinePaymentsPage,
  '/finance/advance-payment': LazyAdvancePaymentPage,
  '/finance/refund': LazyRefundPage,
  '/finance/discount': LazyDiscountPage,
  '/finance/fine': LazyFinePage,
  '/finance/scholarship': LazyScholarshipPage,
  '/finance/due-list': LazyDueListPage,
  '/finance/student-ledger': LazyStudentLedgerPage,
  '/finance/daily-collection': LazyDailyCollectionPage,
  '/finance/cancel-receipt': LazyCancelReceiptPage,
  '/finance/reprint-receipt': LazyReprintReceiptPage,
  // Reports → Print Receipt must open the real receipt printer, not the
  // generic read-only payments table (which has no print action).
  '/reports/print-receipt': LazyPrintReceiptPage,
  '/reports/yearly-collection': LazyYearlyCollectionReportPage,
  '/reports/income-report': LazyIncomeReportPage,
  '/reports/expense-report': LazyExpenseReportPage,
  '/reports/profit-loss': LazyProfitLossReportPage,
  '/reports/cash-book': LazyCashBookReportPage,
  '/reports/class-wise-collection': LazyClassWiseCollectionReportPage,
  '/reports/discount-report': LazyDiscountReportPage,
  // Real voucher report: line items, debit/credit totals, filters and print.
  '/reports/voucher-report': LazyVoucherReportPage,
  '/finance/class-fee': LazyClassFeePage,
  '/finance/transport-fee': LazyTransportFeePage,
  '/transport/allocations': LazyTransportAllocationPage,
  '/transport/settings': LazyTransportSettingsPage,
  '/hostel/allocations': LazyHostelAllocationPage,
  '/hostel/fee-setup': LazyHostelFeeSetupPage,
  '/hostel/occupancy': LazyHostelOccupancyPage,
  '/finance/fee-head': LazyFeeHeadsPage,
  '/finance/fee-structure': LazyFeeStructurePage,
  '/finance/fee-collection': LazyFeeCollectionPage,
  '/finance/fee-collection/final': LazyFeeCollectionPage,
  '/finance/other-income': LazyOtherIncomePage,
  '/finance/income': LazyIncomePage,
  '/finance/donation': LazyDonationPage,
  // Admission receipts are mixed with other fee heads, so the generic
  // income-transaction list cannot show them. Use the dedicated report.
  '/finance/admission-income': LazyAdmissionIncomePage,
  '/finance/expense-category': LazyExpenseCategoriesPage,
  // Salary Setup needs HR-only toolbar actions (roll over / fill missing /
  // bulk delete), so it gets a wrapper around the same cute generic table.
  '/finance/salary-setup': LazySalarySetupPage,
};

const configModules: Record<string, () => Promise<any>> = {
  '/finance/fee-collection': async () => (await import('./configs/feeConfigs')).feeCollectionConfig,
  '/finance/fee-receipt': async () => (await import('./configs/feeConfigs')).feeReceiptConfig,
  '/finance/pending-fees': async () => (await import('./configs/feeConfigs')).pendingFeesConfig,
  '/finance/partial-payment': async () => (await import('./configs/feeConfigs')).partialPaymentConfig,
  '/finance/advance-payment': async () => (await import('./configs/feeConfigs')).advancePaymentConfig,
  '/finance/refund': async () => (await import('./configs/feeConfigs')).refundConfig,
  '/finance/discount': async () => (await import('./configs/feeConfigs')).discountConfig,
  '/finance/fine': async () => (await import('./configs/feeConfigs')).fineConfig,
  '/finance/scholarship': async () => (await import('./configs/feeConfigs')).scholarshipSetupConfig,
  '/finance/due-list': async () => (await import('./configs/feeConfigs')).dueListConfig,
  '/finance/fee-head': async () => (await import('./configs/feeConfigs')).feeHeadConfig,
  '/finance/fee-structure': async () => (await import('./configs/feeConfigs')).feeStructureConfigPage,
  '/finance/class-fee': async () => (await import('./configs/feeConfigs')).classFeeConfig,


  '/finance/other-income': async () => (await import('./configs/incomeConfigs')).otherIncomeConfig,
  '/finance/admission-income': async () => (await import('./configs/incomeConfigs')).admissionIncomeConfig,
  '/finance/transport-income': async () => (await import('./configs/incomeConfigs')).transportIncomeConfig,
  '/finance/hostel-income': async () => (await import('./configs/incomeConfigs')).hostelIncomeConfig,
  '/finance/library-income': async () => (await import('./configs/incomeConfigs')).libraryIncomeConfig,
  '/finance/certificate-charge': async () => (await import('./configs/incomeConfigs')).certificateChargeConfig,
  '/finance/fine-collection': async () => (await import('./configs/incomeConfigs')).fineCollectionConfig,
  '/finance/misc-income': async () => (await import('./configs/incomeConfigs')).miscIncomeConfig,

  '/finance/expense-category': async () => (await import('./configs/expenseConfigs')).expenseCategoryConfig,
  '/finance/add-expense': async () => (await import('./configs/expenseConfigs')).addExpenseConfig,
  '/finance/recurring-expense': async () => (await import('./configs/expenseConfigs')).recurringExpenseConfig,
  '/finance/vendor-payment': async () => (await import('./configs/expenseConfigs')).vendorPaymentConfigExpense,
  '/finance/utility-bills': async () => (await import('./configs/expenseConfigs')).utilityBillsConfig,
  '/finance/purchase-payment': async () => (await import('./configs/expenseConfigs')).purchasePaymentConfig,
  '/finance/maintenance': async () => (await import('./configs/expenseConfigs')).maintenanceConfig,
  '/finance/petty-cash-expense': async () => (await import('./configs/expenseConfigs')).pettyCashConfig,

  '/finance/allowance': async () => (await import('./configs/salaryConfigs')).allowanceConfig,
  '/finance/deduction': async () => (await import('./configs/salaryConfigs')).deductionConfig,
  '/finance/generate-salary': async () => (await import('./configs/salaryConfigs')).generateSalaryConfig,
  '/finance/pay-salary': async () => (await import('./configs/salaryConfigs')).paySalaryConfig,
  '/finance/salary-slip': async () => (await import('./configs/salaryConfigs')).salarySlipConfig,
  '/finance/salary-history': async () => (await import('./configs/salaryConfigs')).salaryHistoryConfig,
  '/finance/bonus': async () => (await import('./configs/salaryConfigs')).bonusConfig,
  '/finance/festival-allowance': async () => (await import('./configs/salaryConfigs')).festivalAllowanceConfig,
  '/finance/overtime': async () => (await import('./configs/salaryConfigs')).overtimeConfig,
  '/finance/advance-salary': async () => (await import('./configs/salaryConfigs')).advanceSalaryConfig,
  '/finance/payroll-report': async () => (await import('./configs/salaryConfigs')).payrollReportConfig,

  '/finance/chart-of-accounts': async () => (await import('./configs/accountingConfigs')).chartOfAccountsConfig,
  '/finance/journal-entry': async () => (await import('./configs/accountingConfigs')).journalEntryConfigPage,
  '/finance/ledger': async () => (await import('./configs/accountingConfigs')).ledgerConfig,
  '/finance/cash-book': async () => (await import('./configs/accountingConfigs')).cashBookConfig,
  '/finance/bank-book': async () => (await import('./configs/accountingConfigs')).bankBookConfig,
  '/finance/general-ledger': async () => (await import('./configs/accountingConfigs')).generalLedgerConfig,
  '/finance/trial-balance': async () => (await import('./configs/accountingConfigs')).trialBalanceConfig,
  '/finance/opening-balance': async () => (await import('./configs/accountingConfigs')).openingBalanceConfig,
  '/finance/closing-balance': async () => (await import('./configs/accountingConfigs')).closingBalanceConfig,
  '/finance/contra-entry': async () => (await import('./configs/accountingConfigs')).contraEntryConfig,
  '/finance/debit-note': async () => (await import('./configs/accountingConfigs')).debitNoteConfig,
  '/finance/credit-note': async () => (await import('./configs/accountingConfigs')).creditNoteConfig,

  '/finance/payment-voucher': async () => (await import('./configs/voucherConfigs')).paymentVoucherConfig,
  '/finance/receipt-voucher': async () => (await import('./configs/voucherConfigs')).receiptVoucherConfig,
  '/finance/journal-voucher': async () => (await import('./configs/voucherConfigs')).journalVoucherConfig,
  '/finance/contra-voucher': async () => (await import('./configs/voucherConfigs')).contraVoucherConfig,
  '/finance/opening-voucher': async () => (await import('./configs/voucherConfigs')).openingVoucherConfig,

  '/finance/bank-accounts': async () => (await import('./configs/bankConfigs')).bankAccountsConfigPage,
  '/finance/cash-transfer': async () => (await import('./configs/bankConfigs')).cashTransferConfig,
  '/finance/bank-deposit': async () => (await import('./configs/bankConfigs')).bankDepositConfig,
  '/finance/withdraw': async () => (await import('./configs/bankConfigs')).withdrawConfig,
  '/finance/cheque-entry': async () => (await import('./configs/bankConfigs')).chequeEntryConfig,
  '/finance/cheque-clearance': async () => (await import('./configs/bankConfigs')).chequeClearanceConfig,
  '/finance/bank-reconciliation': async () => (await import('./configs/bankConfigs')).bankReconciliationConfig,

  '/finance/suppliers': async () => (await import('./configs/purchaseConfigs')).suppliersPageConfig,
  '/finance/purchase-order': async () => (await import('./configs/purchaseConfigs')).purchaseOrderConfig,
  '/finance/purchase-entry': async () => (await import('./configs/purchaseConfigs')).purchaseEntryConfig,
  '/finance/purchase-return': async () => (await import('./configs/purchaseConfigs')).purchaseReturnConfig,
  '/finance/vendor-payment-purchase': async () => (await import('./configs/purchaseConfigs')).vendorPaymentPurchaseConfig,
  '/finance/purchase-report': async () => (await import('./configs/purchaseConfigs')).purchaseReportConfig,

  '/finance/school-assets': async () => (await import('./configs/inventoryConfigs')).schoolAssetsConfig,
  '/finance/furniture': async () => (await import('./configs/inventoryConfigs')).furnitureConfig,
  '/finance/computers': async () => (await import('./configs/inventoryConfigs')).computersConfig,
  '/finance/laboratory': async () => (await import('./configs/inventoryConfigs')).laboratoryConfig,
  '/finance/depreciation': async () => (await import('./configs/inventoryConfigs')).depreciationConfig,
  '/finance/asset-register': async () => (await import('./configs/inventoryConfigs')).assetRegisterConfig,
  '/finance/stock': async () => (await import('./configs/inventoryConfigs')).stockConfig,
  '/finance/stationery': async () => (await import('./configs/inventoryConfigs')).stationeryConfig,
  '/finance/books': async () => (await import('./configs/inventoryConfigs')).booksConfig,
  '/finance/uniform': async () => (await import('./configs/inventoryConfigs')).uniformConfig,
  '/finance/issue-item': async () => (await import('./configs/inventoryConfigs')).issueItemConfig,
  '/finance/receive-item': async () => (await import('./configs/inventoryConfigs')).receiveItemConfig,
  '/finance/stock-report': async () => (await import('./configs/inventoryConfigs')).stockReportConfig,

  '/reports/daily-collection-report': async () => (await import('./configs/reportConfigs')).dailyCollectionReportConfig,
  '/reports/monthly-collection': async () => (await import('./configs/reportConfigs')).monthlyCollectionConfig,
  '/reports/balance-sheet': async () => (await import('./configs/reportConfigs')).balanceSheetConfig,
  '/reports/bank-book': async () => (await import('./configs/reportConfigs')).bankBookReportConfig,
  '/reports/ledger-report': async () => (await import('./configs/reportConfigs')).ledgerReportConfig,
  '/reports/student-ledger': async () => (await import('./configs/reportConfigs')).studentLedgerReportConfig,
  '/reports/fee-head-report': async () => (await import('./configs/reportConfigs')).feeHeadReportConfig,
  '/reports/salary-report': async () => (await import('./configs/reportConfigs')).salaryReportConfig,
  '/reports/outstanding-due': async () => (await import('./configs/reportConfigs')).outstandingDueConfig,
  '/reports/fine-report': async () => (await import('./configs/reportConfigs')).fineReportConfig,
  '/reports/refund-report': async () => (await import('./configs/reportConfigs')).refundReportConfig,
  '/reports/voucher-report': async () => (await import('./configs/reportConfigs')).voucherReportConfig,
  '/reports/audit-report': async () => (await import('./configs/reportConfigs')).auditReportConfig,
  '/reports/print-receipt': async () => (await import('./configs/reportConfigs')).printReceiptConfig,
  '/reports/print-invoice': async () => (await import('./configs/reportConfigs')).printInvoiceConfig,
  '/reports/print-voucher': async () => (await import('./configs/reportConfigs')).printVoucherConfig,
  '/reports/print-salary-slip': async () => (await import('./configs/reportConfigs')).printSalarySlipConfig,
  '/reports/print-ledger': async () => (await import('./configs/reportConfigs')).printLedgerConfig,
  '/reports/print-reports': async () => (await import('./configs/reportConfigs')).printReportsConfig,

  '/system/financial-year': async () => (await import('./configs/systemConfigs')).financialYearConfig,
  '/system/receipt-number-format': async () => (await import('./configs/systemConfigs')).receiptNumberFormatConfig,
  '/system/invoice-number': async () => (await import('./configs/systemConfigs')).invoiceNumberConfig,
  '/system/tax-setup': async () => (await import('./configs/systemConfigs')).taxSetupConfig,
  '/system/school-bank-details': async () => (await import('./configs/systemConfigs')).schoolBankDetailsConfig,
  '/system/receipt-footer': async () => (await import('./configs/systemConfigs')).receiptFooterConfig,
  '/system/print-settings': async () => (await import('./configs/systemConfigs')).printSettingsConfig,
  '/system/my-profile': async () => (await import('./configs/systemConfigs')).myProfileConfig,
  '/system/change-password': async () => (await import('./configs/systemConfigs')).changePasswordConfig,
  '/system/activity-log': async () => (await import('./configs/systemConfigs')).activityLogConfig,
};

const configKeys: Record<string, string> = {
  '/finance/fee-structure': 'feeStructureConfigPage',
  '/finance/admission-income': 'admissionIncomeConfig',
  '/finance/transport-income': 'transportIncomeConfig',
  '/finance/hostel-income': 'hostelIncomeConfig',
  '/finance/library-income': 'libraryIncomeConfig',
  '/finance/certificate-charge': 'certificateChargeConfig',
  '/finance/fine-collection': 'fineCollectionConfig',
  '/finance/misc-income': 'miscIncomeConfig',
};

function LazyConfigPage({ path }: { path: string }) {
  const [config, setConfig] = React.useState<any>(null);
  const [error, setError] = React.useState(false);

React.useEffect(() => {
    const loader = configModules[path];
    if (!loader) { setError(true); return; }
    loader().then(setConfig).catch(() => setError(true));
  }, [path]);

  if (error) return (
    <div className="max-w-3xl mx-auto">
      <Panel><EmptyState theme={THEMES.sky} emoji="🚧" title="Page not found"
        hint="This page has not been configured yet." /></Panel>
    </div>
  );
  if (!config) return loading;
  return <GenericCRUDPage key={path} config={config} />;
}

export default function SubPage() {
  const location = useLocation();
  const path = location.pathname;

  const LazyPage = lazyPageMap[path];
  if (LazyPage) {
    return <Suspense fallback={loading}><LazyPage /></Suspense>;
  }

  if (path.startsWith('/finance/student-invoice-detail/')) {
    return <Suspense fallback={loading}><LazyStudentInvoiceDetailPage /></Suspense>;
  }

  // The cashier screen lives at /finance/fee-collection and /finance/fee-collection/final,
  // and swaps between them with history.replaceState. Treat any sub-path under it
  // (e.g. a stale or hand-typed /finance/fee-collection/fina) as the same page
  // instead of dropping the user on "Page not found".
  if (path.startsWith('/finance/fee-collection')) {
    return <Suspense fallback={loading}><LazyFeeCollectionPage /></Suspense>;
  }

  if (configModules[path]) {
    return <LazyConfigPage path={path} />;
  }

  return (
    <div className="max-w-3xl mx-auto">
      <Panel>
        <EmptyState theme={THEMES.sky} emoji="🧭" title="Page not found"
          hint={`No page configured for: ${path}`} />
      </Panel>
    </div>
  );
}
