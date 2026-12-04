# Role access matrix (SchoolSoftware)

Enforced in two places:
- **Backend:** `backend/config/role_middleware.py` (every `/api/` request), plus existing inline guards.
- **Android:** `features/navigation/RoleAccess.kt`, `ModuleCatalog.canView/canWrite`, and role guards in `AppShell`, module screens and dashboards.

Admin can do everything. `ADMIN` bypasses the role map.

| Role | Can view | Can change |
|---|---|---|
| **ADMIN** | Everything | Everything |
| **ACCOUNTANT** | Students, attendance, exams, fees, payments, accounting, income, HR, library, reports, school setup, communication | Fees, payments, accounting, income, HR, AI settings, system modules |
| **TEACHER** | Students, attendance, exams, CAS, library catalog, communication, own portal | Attendance, marks/CAS, notifications |
| **LIBRARIAN** | Students (lookup), library, communication, portal | Library books/copies/issues/fines/settings |
| **RECEPTIONIST** | Students, attendance, fees, payments, communication, portal | Students/admissions, payment collection, notifications |
| **STAFF** | Transport, hostel, inventory, communication, portal | Nothing by default (admin manages those modules) |
| **STUDENT** | Library catalog, exams/results, certificates, portal | Nothing (portal leave request only) |
| **PARENT** | Exams/results, certificates, portal | Nothing |

Sensitive reads are restricted: accounting/income/HR/payroll and reports are
ADMIN + ACCOUNTANT only; audit and backups are ADMIN only (audit read also for
accountant).

Special write screens:
- Attendance marker + marks entry: ADMIN, TEACHER
- Fee collection: ADMIN, ACCOUNTANT, RECEPTIONIST
- Reports tab: ADMIN, ACCOUNTANT
- AI chat: all roles (backend tool-level gating still applies)

RBAC tables are bootstrapped with:
```bash
cd backend && source venv_mac/bin/activate && python manage.py bootstrap_roles
```
This creates canonical role rows and attaches all users to their `User.role`.

Demo logins: `admin/admin123`, `accountant/accountant123`,
`teacher1/teacher123`, `librarian/librarian123`,
`receptionist/receptionist123`, `staff1/staff123`,
`student1/student123`, `parent1/parent123`.
