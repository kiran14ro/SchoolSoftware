import toast from 'react-hot-toast';
import { hrApi, payrollApi, schoolSetup } from '../api';
import type { Employee, Payslip } from '../types';
import type { PrintSchoolProfile } from './printCompactReceipt';
import { printEmployeeStatement, type StatementStaff } from './printPayslip';

// The letterhead does not change between rows, so fetch it once per session.
let cachedSchool: PrintSchoolProfile | null = null;

const schoolOf = (profile: any): PrintSchoolProfile => ({
  name: profile?.name,
  address: profile?.address,
  phone: profile?.phone,
  email: profile?.email,
  logo: profile?.logo,
  accountant_signature: profile?.accountant_signature,
  accountant_name: profile?.accountant_name,
});

const staffOf = (row: any, employee?: Employee | null): StatementStaff => ({
  employee_code: employee?.employee_code || '',
  employee_name: employee?.full_name
    || `${employee?.first_name || ''} ${employee?.last_name || ''}`.trim()
    || row?.employee_name
    || '',
  designation: employee?.designation_name || '',
  department: employee?.department_name || '',
  staff_type: employee?.staff_type_name || '',
  phone: employee?.phone || '',
});

/**
 * Print the salary slip(s) for the employee in this row.
 *
 * The window is claimed inside the click gesture, before any request: a popup
 * opened after the awaits is blocked by the browser. `printEmployeeStatement`
 * then prints every settled month for that employee, not just the clicked row.
 * Employee details are best-effort — a missing HR record must not stop a slip
 * that already has all of its pay figures.
 */
export async function printSalarySlipReport(row: any): Promise<void> {
  if (!row?.id || !row?.employee) {
    toast.error('This row is not a valid salary slip');
    return;
  }

  const win = window.open('', '_blank', 'width=950,height=850');
  let printed = false;

  try {
    const [schoolRes, slipsRes, employeeResult] = await Promise.all([
      cachedSchool ? Promise.resolve({ data: cachedSchool }) : schoolSetup.getProfile(),
      payrollApi.payslips.list({ employee: row.employee, page_size: 100 }),
      hrApi.employees.get(row.employee).catch(() => null),
    ]);

    cachedSchool = schoolOf(schoolRes.data);
    const slips: Payslip[] = slipsRes.data?.results?.length ? slipsRes.data.results : [row];
    const hasPrintable = slips.some(s => (s.status || '').toLowerCase() !== 'cancelled');

    printed = printEmployeeStatement(staffOf(row, employeeResult?.data), slips, cachedSchool, win);
    if (!printed) {
      toast.error(hasPrintable
        ? 'Popups blocked — print खोल्न browser मा popup allow गर्नुहोस्।'
        : 'Cancelled slip — print garna sakindaina।');
    }
  } catch (err: any) {
    toast.error(err?.response?.data?.detail || 'Salary slip print garna sakeu');
  } finally {
    if (!printed && win && !win.closed) win.close();
  }
}
