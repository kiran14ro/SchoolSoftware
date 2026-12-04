import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Suspense } from 'react';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AcademicYearProvider } from './context/AcademicYearContext';
import { SchoolProvider } from './context/SchoolContext';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import AutoLoginPage from './pages/AutoLoginPage';
import GlobalTableSort from './components/GlobalTableSort';

const LazyStudentDashboard = React.lazy(() => import('./pages/StudentDashboard'));
const LazyParentDashboard = React.lazy(() => import('./pages/ParentDashboard'));
const LazyAccountantDashboard = React.lazy(() => import('./pages/AccountantDashboard'));
const LazyTeacherDashboard = React.lazy(() => import('./pages/TeacherDashboard'));
const LazyStaffDashboard = React.lazy(() => import('./pages/StaffDashboard'));
const LazyReceptionistDashboard = React.lazy(() => import('./pages/ReceptionistDashboard'));
const LazyDashboardPage = React.lazy(() => import('./pages/DashboardPage'));
const LazyStudentsPage = React.lazy(() => import('./pages/StudentsPage'));
const LazyStudentFormPage = React.lazy(() => import('./pages/StudentFormPage'));
const LazyStudentProfilePage = React.lazy(() => import('./pages/StudentProfilePage'));
const LazySchoolSetupPage = React.lazy(() => import('./pages/SchoolSetupPage'));
const LazySignatureSetupPage = React.lazy(() => import('./pages/SignatureSetupPage'));
const LazyAcademicSetupPage = React.lazy(() => import('./pages/AcademicSetupPage'));
const LazySetupPage = React.lazy(() => import('./pages/SetupPage'));
const LazySetupDetailPage = React.lazy(() => import('./pages/SetupDetailPage'));
const LazyFeeHeadsPage = React.lazy(() => import('./pages/FeeHeadsPage'));
const LazyFeeStructurePage = React.lazy(() => import('./pages/FeeStructurePage'));
const LazyInvoicesPage = React.lazy(() => import('./pages/InvoicesPage'));
const LazyInvoiceDetailPage = React.lazy(() => import('./pages/InvoiceDetailPage'));
const LazyPaymentsPage = React.lazy(() => import('./pages/PaymentsPage'));
const LazyRecordPaymentPage = React.lazy(() => import('./pages/RecordPaymentPage'));
const LazyBulkPaymentPage = React.lazy(() => import('./pages/BulkPaymentPage'));
const LazyAccountingPage = React.lazy(() => import('./pages/AccountingPage'));
const LazyJournalEntryPage = React.lazy(() => import('./pages/JournalEntryPage'));
const LazyBankAccountsPage = React.lazy(() => import('./pages/BankAccountsPage'));
const LazyBankTransferPage = React.lazy(() => import('./pages/BankTransferPage'));
const LazyExpensesPage = React.lazy(() => import('./pages/ExpensesPage'));
const LazyExpenseCategoriesPage = React.lazy(() => import('./pages/ExpenseCategoriesPage'));
const LazyIncomePage = React.lazy(() => import('./pages/IncomePage'));
const LazyHRPage = React.lazy(() => import('./pages/HRPage'));
const LazyStaffDashboardPage = React.lazy(() => import('./pages/StaffDashboardPage'));
const LazyStaffDirectoryPage = React.lazy(() => import('./pages/StaffDirectoryPage'));
const LazyStaffProfilePage = React.lazy(() => import('./pages/StaffProfilePage'));
const LazyStaffRecordsPage = React.lazy(() => import('./pages/staff/StaffRecordsPage'));
const LazyStaffExitPage = React.lazy(() => import('./pages/staff/StaffExitPage'));
const LazyStaffReportsPage = React.lazy(() => import('./pages/staff/StaffReportsPage'));
const LazyStaffIdCardPage = React.lazy(() => import('./pages/staff/StaffIdCardPage'));
const LazyLeaveManagementPage = React.lazy(() => import('./pages/LeaveManagementPage'));
const LazyPayrollPage = React.lazy(() => import('./pages/PayrollPage'));
const LazyBulkPayrollPage = React.lazy(() => import('./pages/BulkPayrollPage'));
const LazyPaySalaryRunPage = React.lazy(() => import('./pages/PaySalaryRunPage'));
const LazySalaryBatchesPage = React.lazy(() => import('./pages/SalaryBatchesPage'));
const LazySalaryRegisterPage = React.lazy(() => import('./pages/SalaryRegisterPage'));
const LazyPaySalaryPage = React.lazy(() => import('./pages/PaySalaryPage'));
const LazyInventoryPage = React.lazy(() => import('./pages/InventoryPage'));
const LazySuppliersPage = React.lazy(() => import('./pages/SuppliersPage'));
const LazyLibraryPage = React.lazy(() => import('./pages/LibraryPage'));
const LazyLibraryDashboard = React.lazy(() => import('./pages/library/LibraryDashboard'));
const LazyLibraryBooksPage = React.lazy(() => import('./pages/library/LibraryBooksPage'));
const LazyLibraryAuthorsPage = React.lazy(() => import('./pages/library/LibraryAuthorsPage'));
const LazyLibraryPublishersPage = React.lazy(() => import('./pages/library/LibraryPublishersPage'));
const LazyLibraryCategoriesPage = React.lazy(() => import('./pages/library/LibraryCategoriesPage'));
const LazyLibrarySubjectsPage = React.lazy(() => import('./pages/library/LibrarySubjectsPage'));
const LazyLibraryLocationsPage = React.lazy(() => import('./pages/library/LibraryLocationsPage'));
const LazyLibraryCopiesPage = React.lazy(() => import('./pages/library/LibraryCopiesPage'));
const LazyLibraryMembersPage = React.lazy(() => import('./pages/library/LibraryMembersPage'));
const LazyLibraryIssuePage = React.lazy(() => import('./pages/library/LibraryIssuePage'));
const LazyLibraryReturnPage = React.lazy(() => import('./pages/library/LibraryReturnPage'));
const LazyLibraryCurrentIssuesPage = React.lazy(() => import('./pages/library/LibraryCurrentIssuesPage'));
const LazyLibraryOverduePage = React.lazy(() => import('./pages/library/LibraryOverduePage'));
const LazyLibraryReservationsPage = React.lazy(() => import('./pages/library/LibraryReservationsPage'));
const LazyLibraryFinesPage = React.lazy(() => import('./pages/library/LibraryFinesPage'));
const LazyLibraryLostDamagedPage = React.lazy(() => import('./pages/library/LibraryLostDamagedPage'));
const LazyLibraryAcquisitionPage = React.lazy(() => import('./pages/library/LibraryAcquisitionPage'));
const LazyLibrarySuppliersPage = React.lazy(() => import('./pages/library/LibrarySuppliersPage'));
const LazyLibraryDonationsPage = React.lazy(() => import('./pages/library/LibraryDonationsPage'));
const LazyLibraryStockVerificationPage = React.lazy(() => import('./pages/library/LibraryStockVerificationPage'));
const LazyLibraryVisitsPage = React.lazy(() => import('./pages/library/LibraryVisitsPage'));
const LazyLibraryReportsPage = React.lazy(() => import('./pages/library/LibraryReportsPage'));
const LazyLibrarySettingsPage = React.lazy(() => import('./pages/library/LibrarySettingsPage'));
const LazyLibraryOPACPage = React.lazy(() => import('./pages/library/LibraryOPACPage'));
const LazyLibraryClearancePage = React.lazy(() => import('./pages/library/LibraryClearancePage'));
const LazyLibraryMemberCardsPage = React.lazy(() => import('./pages/library/LibraryMemberCardsPage'));
const LazyTransportPage = React.lazy(() => import('./pages/TransportPage'));
const LazyHostelPage = React.lazy(() => import('./pages/HostelPage'));
const LazyFacilitiesPage = React.lazy(() => import('./pages/FacilitiesPage'));
const LazyNotificationPage = React.lazy(() => import('./pages/NotificationPage'));
const LazyReportsPage = React.lazy(() => import('./pages/ReportsPage'));
const LazyCertificatesPage = React.lazy(() => import('./pages/CertificatesPage'));
const LazyAuditLogPage = React.lazy(() => import('./pages/AuditLogPage'));
const LazySettingsPage = React.lazy(() => import('./pages/SettingsPage'));
const LazyBranchesPage = React.lazy(() => import('./pages/BranchesPage'));
const LazyScholarshipsPage = React.lazy(() => import('./pages/ScholarshipsPage'));
const LazyOnlinePaymentsPage = React.lazy(() => import('./pages/OnlinePaymentsPage'));
const LazyAttendancePage = React.lazy(() => import('./pages/AttendancePage'));
const LazyExaminationPage = React.lazy(() => import('./pages/ExaminationPage'));
const LazyCASPage = React.lazy(() => import('./pages/CASPage'));
const LazySubPage = React.lazy(() => import('./pages/SubPage'));
const LazyExpenseReportPage = React.lazy(() => import('./pages/ExpenseReportPage'));
const LazyBalanceSheetPage = React.lazy(() => import('./pages/BalanceSheetPage'));
const LazyBankBookPage = React.lazy(() => import('./pages/BankBookPage'));
const LazyLedgerReportPage = React.lazy(() => import('./pages/LedgerReportPage'));
const LazyStudentLedgerPage = React.lazy(() => import('./pages/StudentLedgerPage'));
const LazyOutstandingDuePage = React.lazy(() => import('./pages/OutstandingDuePage'));
const LazyFineReportPage = React.lazy(() => import('./pages/FineReportPage'));
const LazyAuditReportPage = React.lazy(() => import('./pages/AuditReportPage'));
const LazyFeeHeadReportPage = React.lazy(() => import('./pages/FeeHeadReportPage'));
const LazySalaryReportPage = React.lazy(() => import('./pages/SalaryReportPage'));
const LazyPromotionWizardPage = React.lazy(() => import('./pages/PromotionWizardPage'));
const LazyAIChatPage = React.lazy(() => import('./pages/AIChatPage'));
const LazyAISettingsPage = React.lazy(() => import('./pages/AISettingsPage'));
const LazyAIAuditLogPage = React.lazy(() => import('./pages/AIAuditLogPage'));
const LazyAuthLogPage = React.lazy(() => import('./pages/AuthLogPage'));
const LazyDigitalBellPage = React.lazy(() => import('./pages/DigitalBellPage'));
const LazyDigitalBellDisplay = React.lazy(() => import('./pages/DigitalBellDisplay'));
const LazyStudentFacilitiesSetupPage = React.lazy(() => import('./pages/StudentFacilitiesSetupPage'));

function DashboardRouter() {
  const { user } = useAuth();
  // Every role lands on a page built for that role - never the admin dashboard.
  switch (user?.role) {
    case 'ACCOUNTANT': return <LazyAccountantDashboard />;
    case 'TEACHER': return <LazyTeacherDashboard />;
    case 'STUDENT': return <LazyStudentDashboard />;
    case 'PARENT': return <LazyParentDashboard />;
    case 'STAFF': return <LazyStaffDashboard />;
    case 'LIBRARIAN': return <LazyLibraryDashboard />;
    case 'RECEPTIONIST': return <LazyReceptionistDashboard />;
    default: return <LazyDashboardPage />;
  }
}

function ProtectedRoute({ children, roles }: { children: React.ReactNode; roles?: string[] }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="flex items-center justify-center h-screen"><div className="animate-spin h-8 w-8 border-4 border-blue-500 border-t-transparent rounded-full"></div></div>;
  if (!user) return <Navigate to="/login" />;
  if (roles && !roles.includes(user.role)) {
    const fallbacks: Record<string, string> = {
      ADMIN: '/',
      ACCOUNTANT: '/accountant-dashboard',
      TEACHER: '/teacher-dashboard',
      STUDENT: '/student-dashboard',
      PARENT: '/parent-dashboard',
      STAFF: '/staff-dashboard',
      LIBRARIAN: '/library/dashboard',
      RECEPTIONIST: '/receptionist-dashboard',
    };
    return <Navigate to={fallbacks[user.role] || '/' } />;
  }
  return <Layout>{children}</Layout>;
}

function AppRoutes() {
  const location = useLocation();
  return (
    <Routes location={location} key={location.pathname}>
      <Route path="/login" element={<LoginPage />} />
      {/* JWT-in-URL auto-login is a local dev helper (start.bat). Disabled online. */}
      <Route path="/autologin" element={import.meta.env.DEV ? <AutoLoginPage /> : <Navigate to="/login" replace />} />
      <Route path="/" element={<ProtectedRoute><DashboardRouter /></ProtectedRoute>} />
      <Route path="/student-dashboard" element={<ProtectedRoute roles={['STUDENT']}><LazyStudentDashboard /></ProtectedRoute>} />
      <Route path="/parent-dashboard" element={<ProtectedRoute roles={['PARENT']}><LazyParentDashboard /></ProtectedRoute>} />
      <Route path="/accountant-dashboard" element={<ProtectedRoute roles={['ACCOUNTANT']}><LazyAccountantDashboard /></ProtectedRoute>} />
      <Route path="/teacher-dashboard" element={<ProtectedRoute roles={['TEACHER']}><LazyTeacherDashboard /></ProtectedRoute>} />
      <Route path="/staff-dashboard" element={<ProtectedRoute roles={['STAFF']}><LazyStaffDashboard /></ProtectedRoute>} />
      <Route path="/receptionist-dashboard" element={<ProtectedRoute roles={['RECEPTIONIST']}><LazyReceptionistDashboard /></ProtectedRoute>} />
      <Route path="/students" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'TEACHER', 'RECEPTIONIST']}><LazyStudentsPage /></ProtectedRoute>} />
      <Route path="/students/add" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'TEACHER', 'RECEPTIONIST']}><LazyStudentFormPage /></ProtectedRoute>} />
      <Route path="/students/:id/edit" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'TEACHER']}><LazyStudentFormPage /></ProtectedRoute>} />
      <Route path="/promotion-wizard" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyPromotionWizardPage /></ProtectedRoute>} />
      <Route path="/students/:id/profile" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'TEACHER', 'PARENT', 'RECEPTIONIST']}><LazyStudentProfilePage /></ProtectedRoute>} />
      <Route path="/school-setup" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazySchoolSetupPage /></ProtectedRoute>} />
      <Route path="/signatures" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazySignatureSetupPage /></ProtectedRoute>} />
      <Route path="/setup" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazySetupPage /></ProtectedRoute>} />
      <Route path="/setup/:group/:tab" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazySetupDetailPage /></ProtectedRoute>} />
      <Route path="/academic-setup" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'TEACHER']}><LazyAcademicSetupPage /></ProtectedRoute>} />
      <Route path="/fee-heads" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyFeeHeadsPage /></ProtectedRoute>} />
      <Route path="/fee-structure" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyFeeStructurePage /></ProtectedRoute>} />
      <Route path="/invoices" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyInvoicesPage /></ProtectedRoute>} />
      <Route path="/invoices/:id" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyInvoiceDetailPage /></ProtectedRoute>} />
      <Route path="/payments" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyPaymentsPage /></ProtectedRoute>} />
      <Route path="/record-payment" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyRecordPaymentPage /></ProtectedRoute>} />
      <Route path="/bulk-payment" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyBulkPaymentPage /></ProtectedRoute>} />
      <Route path="/accounting" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyAccountingPage /></ProtectedRoute>} />
      <Route path="/journal-entry" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyJournalEntryPage /></ProtectedRoute>} />
      <Route path="/bank-accounts" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyBankAccountsPage /></ProtectedRoute>} />
      <Route path="/bank-transfer" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyBankTransferPage /></ProtectedRoute>} />
      <Route path="/expenses" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyExpensesPage /></ProtectedRoute>} />
      <Route path="/expense-categories" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyExpenseCategoriesPage /></ProtectedRoute>} />
      <Route path="/income" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyIncomePage /></ProtectedRoute>} />
      <Route path="/hr" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyHRPage /></ProtectedRoute>} />

      {/* ----- Staff Management module ----- */}
      <Route path="/staff/dashboard" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyStaffDashboardPage /></ProtectedRoute>} />
      <Route path="/staff/directory" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyStaffDirectoryPage /></ProtectedRoute>} />
      <Route path="/staff/profile/:id" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyStaffProfilePage /></ProtectedRoute>} />
      <Route path="/staff/profile" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyStaffProfilePage /></ProtectedRoute>} />
      <Route path="/staff/records" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyStaffRecordsPage /></ProtectedRoute>} />
      <Route path="/staff/exits" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyStaffExitPage /></ProtectedRoute>} />
      <Route path="/staff/reports" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyStaffReportsPage /></ProtectedRoute>} />
      <Route path="/staff/id-card" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyStaffIdCardPage /></ProtectedRoute>} />
      <Route path="/leave-management" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyLeaveManagementPage /></ProtectedRoute>} />
      <Route path="/payroll" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyPayrollPage /></ProtectedRoute>} />
    <Route path="/payroll/bulk" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyBulkPayrollPage /></ProtectedRoute>} />
    <Route path="/payroll/pay" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyPaySalaryRunPage /></ProtectedRoute>} />
    <Route path="/payroll/batches" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazySalaryBatchesPage /></ProtectedRoute>} />
    <Route path="/payroll/register" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazySalaryRegisterPage /></ProtectedRoute>} />
    <Route path="/finance/pay-salary" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyPaySalaryPage /></ProtectedRoute>} />
    <Route path="/pay-salary" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyPaySalaryPage /></ProtectedRoute>} />
      <Route path="/inventory" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyInventoryPage /></ProtectedRoute>} />
      <Route path="/suppliers" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazySuppliersPage /></ProtectedRoute>} />
      <Route path="/library" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibraryDashboard /></ProtectedRoute>} />
      <Route path="/library/dashboard" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibraryDashboard /></ProtectedRoute>} />
      <Route path="/library/books" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibraryBooksPage /></ProtectedRoute>} />
      <Route path="/library/authors" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibraryAuthorsPage /></ProtectedRoute>} />
      <Route path="/library/publishers" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibraryPublishersPage /></ProtectedRoute>} />
      <Route path="/library/categories" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibraryCategoriesPage /></ProtectedRoute>} />
      <Route path="/library/subjects" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibrarySubjectsPage /></ProtectedRoute>} />
      <Route path="/library/locations" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibraryLocationsPage /></ProtectedRoute>} />
      <Route path="/library/copies" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibraryCopiesPage /></ProtectedRoute>} />
      <Route path="/library/members" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibraryMembersPage /></ProtectedRoute>} />
      <Route path="/library/issue" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibraryIssuePage /></ProtectedRoute>} />
      <Route path="/library/return" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibraryReturnPage /></ProtectedRoute>} />
      <Route path="/library/current-issues" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibraryCurrentIssuesPage /></ProtectedRoute>} />
      <Route path="/library/overdue" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibraryOverduePage /></ProtectedRoute>} />
      <Route path="/library/reservations" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibraryReservationsPage /></ProtectedRoute>} />
      <Route path="/library/fines" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibraryFinesPage /></ProtectedRoute>} />
      <Route path="/library/lost-damaged" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibraryLostDamagedPage /></ProtectedRoute>} />
      <Route path="/library/acquisition" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibraryAcquisitionPage /></ProtectedRoute>} />
      <Route path="/library/suppliers" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibrarySuppliersPage /></ProtectedRoute>} />
      <Route path="/library/donations" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibraryDonationsPage /></ProtectedRoute>} />
      <Route path="/library/stock-verification" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibraryStockVerificationPage /></ProtectedRoute>} />
      <Route path="/library/visits" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibraryVisitsPage /></ProtectedRoute>} />
      <Route path="/library/reports" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibraryReportsPage /></ProtectedRoute>} />
      <Route path="/library/settings" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibrarySettingsPage /></ProtectedRoute>} />
      <Route path="/library/clearance" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibraryClearancePage /></ProtectedRoute>} />
      <Route path="/library/member-cards" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN']}><LazyLibraryMemberCardsPage /></ProtectedRoute>} />
      <Route path="/library/opac" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'LIBRARIAN', 'STUDENT', 'TEACHER', 'STAFF']}><LazyLibraryOPACPage /></ProtectedRoute>} />
      <Route path="/transport" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyTransportPage /></ProtectedRoute>} />
      <Route path="/hostel" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyHostelPage /></ProtectedRoute>} />
      <Route path="/facilities" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyFacilitiesPage /></ProtectedRoute>} />
      <Route path="/facilities/setup" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyStudentFacilitiesSetupPage /></ProtectedRoute>} />
      <Route path="/notifications" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyNotificationPage /></ProtectedRoute>} />
      <Route path="/reports" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyReportsPage /></ProtectedRoute>} />
      <Route path="/certificates" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyCertificatesPage /></ProtectedRoute>} />
      <Route path="/audit-log" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyAuditLogPage /></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazySettingsPage /></ProtectedRoute>} />
      <Route path="/branches" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyBranchesPage /></ProtectedRoute>} />
      <Route path="/scholarships" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyScholarshipsPage /></ProtectedRoute>} />
      <Route path="/online-payments" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyOnlinePaymentsPage /></ProtectedRoute>} />
      <Route path="/attendance" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'TEACHER', 'STUDENT']}><LazyAttendancePage /></ProtectedRoute>} />
      <Route path="/examination" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'TEACHER', 'STUDENT']}><LazyExaminationPage /></ProtectedRoute>} />
      <Route path="/cas" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'TEACHER', 'STUDENT', 'PARENT']}><LazyCASPage /></ProtectedRoute>} />
      <Route path="/finance/*" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazySubPage /></ProtectedRoute>} />
      {/* Transport and Hostel split into sub-pages (allocations, rates, occupancy).
          They are looked up in SubPage's map by full path, so the wildcard is what
          makes /hostel/fee-setup and /transport/allocations reachable at all. */}
      <Route path="/transport/*" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazySubPage /></ProtectedRoute>} />
      <Route path="/hostel/*" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazySubPage /></ProtectedRoute>} />
      <Route path="/reports/expense-report" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyExpenseReportPage /></ProtectedRoute>} />
      <Route path="/reports/balance-sheet" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyBalanceSheetPage /></ProtectedRoute>} />
      <Route path="/reports/bank-book" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyBankBookPage /></ProtectedRoute>} />
      <Route path="/reports/ledger-report" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyLedgerReportPage /></ProtectedRoute>} />
      <Route path="/reports/student-ledger" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyStudentLedgerPage /></ProtectedRoute>} />
      <Route path="/reports/fee-head-report" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyFeeHeadReportPage /></ProtectedRoute>} />
      <Route path="/reports/salary-report" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazySalaryReportPage /></ProtectedRoute>} />
      <Route path="/reports/outstanding-due" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyOutstandingDuePage /></ProtectedRoute>} />
      <Route path="/reports/fine-report" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyFineReportPage /></ProtectedRoute>} />
      <Route path="/reports/audit-report" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyAuditReportPage /></ProtectedRoute>} />
      <Route path="/reports/*" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazySubPage /></ProtectedRoute>} />
      <Route path="/system/*" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazySubPage /></ProtectedRoute>} />
      <Route path="/ai-chat" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'TEACHER', 'STAFF', 'STUDENT', 'PARENT', 'LIBRARIAN', 'RECEPTIONIST']}><LazyAIChatPage /></ProtectedRoute>} />
      <Route path="/ai-settings" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyAISettingsPage /></ProtectedRoute>} />
      <Route path="/ai-audit-log" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyAIAuditLogPage /></ProtectedRoute>} />
      <Route path="/auth-log" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT']}><LazyAuthLogPage /></ProtectedRoute>} />
      <Route path="/digital-bell" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'TEACHER']}><LazyDigitalBellPage /></ProtectedRoute>} />
      <Route path="/digital-bell/display" element={<ProtectedRoute roles={['ADMIN', 'ACCOUNTANT', 'TEACHER']}><LazyDigitalBellDisplay /></ProtectedRoute>} />
      <Route path="/examination/bulk-routine" element={<Navigate to="/examination" replace />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50 px-4 text-center">
      <p className="text-6xl font-black text-slate-200">404</p>
      <h1 className="mt-2 text-lg font-bold text-slate-700">Page not found</h1>
      <p className="mt-1 text-sm text-slate-500">
        The page you are looking for does not exist or has been moved.
      </p>
      <a
        href="/"
        className="mt-5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-600 px-5 py-2.5 text-sm font-bold text-white shadow-md transition-all hover:shadow-lg"
      >
        Go to Dashboard
      </a>
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <SchoolProvider>
        <AcademicYearProvider>
          <BrowserRouter>
            <Suspense fallback={<div className="flex items-center justify-center h-screen"><div className="animate-spin h-8 w-8 border-4 border-blue-500 border-t-transparent rounded-full"></div></div>}>
              <AppRoutes />
            </Suspense>
            <Toaster position="top-right" />
            <GlobalTableSort />
          </BrowserRouter>
        </AcademicYearProvider>
      </SchoolProvider>
    </AuthProvider>
  );
}

export default App;
