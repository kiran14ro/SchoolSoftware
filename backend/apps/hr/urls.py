from django.urls import path, include
from rest_framework.routers import DefaultRouter

from .views import (DepartmentViewSet, DesignationViewSet, SalaryStructureViewSet,
                    PayslipViewSet, AllowanceViewSet, DeductionViewSet, LeaveTypeViewSet,
EmployeeLeaveViewSet, TeacherSubjectAssignmentViewSet,
                    PaymentBatchViewSet, SalaryAdvanceViewSet,
                    StaffDeductionViewSet, PayrollDeductionViewSet, StaffLoanViewSet)
from .views_staff import (
    StaffTypeViewSet, EmploymentTypeViewSet, ShiftViewSet, HRSettingView,
    StaffDocumentTypeViewSet, TrainingTypeViewSet, PerformanceCriterionViewSet,
    ContractTypeViewSet, ExitTypeViewSet, EmployeeViewSet,
    EmployeeQualificationViewSet, EmployeeDocumentViewSet, EmployeeTrainingViewSet,
    PerformanceEvaluationViewSet, EmployeeContractViewSet, EmployeeTransferViewSet,
    EmployeeExitViewSet, ClearanceRecordViewSet, AssetViewSet, AssetAssignmentViewSet,
    LeaveBalanceViewSet,
)
from .dashboard import staff_dashboard, staff_reports

router = DefaultRouter()

# --- pre-existing ---
# NOTE: `employees` is registered once, from views_staff. The Staff Management
# viewset is a strict superset of the original (it adds the profile/deactivate/
# reactivate actions, the sensitive-field gate and deactivate-instead-of-delete).
# Registering the same prefix twice makes the last one silently win, which hid
# those actions and let DELETE fall through to a hard delete.
router.register(r'departments', DepartmentViewSet)
router.register(r'designations', DesignationViewSet)
router.register(r'subject-assignments', TeacherSubjectAssignmentViewSet)
router.register(r'salary-structures', SalaryStructureViewSet)
router.register(r'payslips', PayslipViewSet)
router.register(r'allowances', AllowanceViewSet)
router.register(r'deductions', DeductionViewSet)
# The rule-based deduction engine: the catalogue above says what may be
# deducted, these three say who has it, what was actually taken, and what is
# still owed on a loan.
router.register(r'staff-deductions', StaffDeductionViewSet)
router.register(r'payroll-deductions', PayrollDeductionViewSet)
router.register(r'staff-loans', StaffLoanViewSet)
router.register(r'leave-types', LeaveTypeViewSet)
router.register(r'employee-leaves', EmployeeLeaveViewSet)
# Salary release runs. Read-only: a batch is a historical fact, and the
# individual months inside it are the records that must stay intact.
router.register(r'payment-batches', PaymentBatchViewSet)
router.register(r'salary-advances', SalaryAdvanceViewSet)

# --- setup tables ---
router.register(r'staff-types', StaffTypeViewSet)
router.register(r'employment-types', EmploymentTypeViewSet)
router.register(r'shifts', ShiftViewSet)
router.register(r'staff-document-types', StaffDocumentTypeViewSet)
router.register(r'training-types', TrainingTypeViewSet)
router.register(r'performance-criteria', PerformanceCriterionViewSet)
router.register(r'contract-types', ContractTypeViewSet)
router.register(r'exit-types', ExitTypeViewSet)

# --- staff records ---
router.register(r'employees', EmployeeViewSet)
router.register(r'qualifications', EmployeeQualificationViewSet)
router.register(r'staff-documents', EmployeeDocumentViewSet)
router.register(r'trainings', EmployeeTrainingViewSet)
router.register(r'performances', PerformanceEvaluationViewSet)
router.register(r'contracts', EmployeeContractViewSet)
router.register(r'transfers', EmployeeTransferViewSet)
router.register(r'exits', EmployeeExitViewSet)
router.register(r'clearances', ClearanceRecordViewSet)
router.register(r'assets', AssetViewSet)
router.register(r'asset-assignments', AssetAssignmentViewSet)
router.register(r'leave-balances', LeaveBalanceViewSet)

urlpatterns = [
    path('dashboard/', staff_dashboard, name='staff-dashboard'),
    path('reports/', staff_reports, name='staff-reports'),
    # One settings row, read and written at the same URL.
    #
    # Deliberately not a router route: a viewset registered the usual way only
    # accepts a write on its *detail* route, so the policy screen's PATCH to
    # `/settings/` came back 405 and every setting appeared to save while
    # nothing changed. A singleton has no id worth putting in the URL.
    path('settings/', HRSettingView.as_view({'get': 'list',
                                             'patch': 'partial_update',
                                             'put': 'partial_update'}),
         name='hr-settings'),
    path('', include(router.urls)),
]
