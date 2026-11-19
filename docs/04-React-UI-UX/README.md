# Volume 4: React UI/UX

## Overview

The frontend is a single-page application built with **React 18**, **TypeScript**, and **Vite**. It consumes the Django REST Framework backend via a centralized Axios API client. The UI uses **Tailwind CSS** for utility-first styling with a custom design system (cards, badges, modals, tables) and **inline SVG icons** (Heroicons-style stroke icons defined directly in `Layout.tsx`).

**Entry point:** `frontend/src/App.tsx`
**Dev server port:** `3000` (proxied to backend `http://localhost:8000`)

---

## Project Structure

```
frontend/
  src/
    api/
      client.ts          # Axios instance with auth interceptors
      index.ts           # All API service modules (crud helper + domain APIs)
    components/
      Layout.tsx         # Sidebar + topbar shell with nav groups
      NepaliDateField.tsx # Custom date input for Bikram Sambat dates
    context/
      AuthContext.tsx     # JWT auth state, login/logout, role helpers
    pages/
      LoginPage.tsx
      DashboardPage.tsx
      InventoryPage.tsx
      LibraryPage.tsx
      TransportPage.tsx
      HostelPage.tsx
      ReportsPage.tsx
      NotificationPage.tsx
      CertificatesPage.tsx
      AuditLogPage.tsx
      ... (30+ pages)
    types/
      index.ts            # TypeScript interfaces for all API responses
    App.tsx               # Router + route definitions
    main.tsx              # React mount
  vite.config.ts
  package.json
  tailwind.config.js     (implied by class usage)
  postcss.config.js      (implied)
```

---

## Routing

Defined in `App.tsx` using React Router v6 `BrowserRouter` + `Routes` + `Route`.

**Public route:**
- `/login` → `LoginPage`

**Protected routes** wrap page components in `ProtectedRoute`, which checks `useAuth()`:
- If `loading` → spinner
- If no `user` → `Navigate` to `/login`
- Otherwise → renders `<Layout>{children}</Layout>`

**Route map (actual):**

| Path | Page Component | Module |
|------|---------------|--------|
| `/` | `DashboardPage` | Dashboard |
| `/login` | `LoginPage` | Auth |
| `/students` | `StudentsPage` | Students |
| `/fee-heads` | `FeeHeadsPage` | Fees |
| `/fee-structure` | `FeeStructurePage` | Fees |
| `/invoices` | `InvoicesPage` | Fees |
| `/invoices/:id` | `InvoiceDetailPage` | Fees |
| `/payments` | `PaymentsPage` | Payments |
| `/payments/record` | `RecordPaymentPage` | Payments |
| `/reports` | `ReportsPage` | Reports |
| `/school-setup` | `SchoolSetupPage` | School |
| `/attendance` | `AttendancePage` | Attendance |
| `/examination` | `ExaminationPage` | Examination |
| `/accounting` | `AccountingPage` | Accounting |
| `/hr` | `HRPage` | HR |
| `/payroll` | `PayrollPage` | Payroll |
| `/inventory` | `InventoryPage` | Inventory |
| `/library` | `LibraryPage` | Library |
| `/transport` | `TransportPage` | Transport |
| `/hostel` | `HostelPage` | Hostel |
| `/notifications` | `NotificationPage` | Notifications |
| `/expenses` | `ExpensesPage` | Fees |
| `/certificates` | `CertificatesPage` | Certificates |
| `/audit-log` | `AuditLogPage` | Audit |
| `/settings` | `SettingsPage` | System |
| `/branches` | `BranchesPage` | System |
| `/scholarships` | `ScholarshipsPage` | Students |
| `/suppliers` | `SuppliersPage` | Inventory |
| `/bank-accounts` | `BankAccountsPage` | Accounting |
| `/leave-management` | `LeaveManagementPage` | HR |
| `/online-payments` | `OnlinePaymentsPage` | Payments |
| `/students/:id/profile` | `StudentProfilePage` | Students |

---

## State Management — AuthContext

**File:** `frontend/src/context/AuthContext.tsx`

Uses React Context + `useState` + `useEffect`. No external state library (Redux/Zustand) is used.

**State:**
- `user: User | null` — current authenticated user profile
- `loading: boolean` — true while checking stored token on mount

**Actions:**
- `login(username, password)` — calls `POST /api/auth/login/`, stores `access` + `refresh` tokens in `localStorage`, sets user
- `logout()` — clears both tokens from `localStorage`, sets user to null

**Derived booleans:**
- `isAdmin` — `user?.role === 'ADMIN' || user?.role === 'ACCOUNTANT'`
- `isStudent` — `user?.role === 'STUDENT'`
- `isParent` — `user?.role === 'PARENT'`

**Bootstrap:** On mount, if `access_token` exists in localStorage, calls `GET /api/auth/profile/` to restore session. On failure, tokens are cleared.

---

## API Client

**File:** `frontend/src/api/client.ts`

Built on **Axios**. Key behaviors:

- `baseURL: '/api'`
- Request interceptor: attaches `Bearer <access_token>` from `localStorage`
- Response interceptor: on `401`, attempts token refresh via `POST /api/auth/refresh/`. If refresh fails, clears tokens and redirects to `/login`

**File:** `frontend/src/api/index.ts`

A `crud<T>(basePath)` helper generates `{ list, get, create, update, delete }` methods for standard REST endpoints. Domain-specific API modules are then composed:

```ts
export const inventoryApi = {
  categories: crud<InventoryCategory>('/inventory/categories/'),
  products: crud<Product>('/inventory/products/'),
  stockMovements: (params) => api.get(...),   // custom list
  purchases: crud<Purchase>('/inventory/purchases/'),
};
// Similar pattern for: students, fees, payments, reports, library, transport,
// hostel, notifications, certificates, audit, backup, portal, accounting, hr, payroll
```

All types are imported from `../types` and defined in `frontend/src/types/index.ts`.

---

## Layout & Navigation

**File:** `frontend/src/components/Layout.tsx`

**Sidebar:**
- Fixed left, gradient `from-teal-600 via-teal-500 to-emerald-500`
- Collapsible: collapsed width `68px`, expanded width `240px`
- Contains logo (school emoji icon + "SchoolSoftware") and collapse button
- Navigation is organized into `navGroups`:
  - **Main**: Dashboard
  - **Academic**: Students, School Setup, Attendance, Examination, Scholarships
  - **Finance**: Fee Heads, Fee Structure, Invoices, Payments, Accounting, Bank Accounts, Expenses, Online Payments
  - **Administration**: HR/Staff, Leave Management, Payroll, Inventory, Suppliers, Library, Certificates, Audit Log
  - **Services**: Transport, Hostel
  - **Communication**: Notifications
  - **Reports**: Reports
  - **System**: Branches, Settings

Each group is collapsible via `NavGroup` sub-component. Active route is highlighted with `bg-white/20`. Icons are inline SVG components (e.g., `IconHome`, `IconStudents`) using Heroicons stroke paths at `w-[18px] h-[18px]`.

**Topbar:**
- Sticky, `bg-white/60 backdrop-blur-md`
- Left: dynamic page title derived from current route path matching `navGroups`
- Right: current date, role badge, logout button

**User pill (bottom of sidebar):** Shows user avatar (first letter), full name, and role.

---

## Styling — Tailwind CSS

The project uses Tailwind CSS utility classes extensively. Custom CSS utilities are referenced via Tailwind's arbitrary value syntax and assumed config classes:

- **Animations:** `animate-fadeIn`, `animate-slideUp`, `animate-slideDown`, `animate-spin`
- **Card:** `.card` — white/70 backdrop-blur rounded-2xl shadow
- **Badge:** `.badge`, `.badge-success`, `.badge-danger`, `.badge-info`, `.badge-warning`
- **Button:** `.btn`, `.btn-primary`, `.btn-secondary`, `.btn-danger`, `.btn-success`, `.btn-sm`
- **Input:** `.input` — styled form inputs
- **Select:** `.select` — styled dropdowns
- **Label:** `.label` — form field labels
- **Table:** `.table-container` — scrollable table wrapper
- **Modal:** `.modal-backdrop` — fixed overlay
- **Empty state:** `.empty-state`, `.empty-state-icon`
- **Stat card:** `.stat-card`

**Color palette:** Teal/Emerald gradients (`teal-500`, `emerald-500`) dominate the brand identity.

---

## Icons

No icon library (Lucide/React Icons) is installed as a dependency. All icons are defined as inline React components in `Layout.tsx` using SVG with `strokeWidth={1.8}` and `stroke="currentColor"`. This pattern is repeated in page components for inline icons (e.g., Dashboard stats, Reports export button).

---

## Vite Configuration

**File:** `frontend/vite.config.ts`

```ts
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      }
    }
  }
});
```

All `/api/*` requests are proxied to the Django backend during development, avoiding CORS issues.

---

## Authentication Flow

1. User enters credentials on `LoginPage`
2. `AuthContext.login()` calls `POST /api/auth/login/` (JWT SimpleJWT)
3. Response contains `{ access, refresh, user }`
4. Tokens stored in `localStorage`
5. Axios request interceptor auto-attaches `Bearer` token
6. On 401, response interceptor attempts refresh token flow
7. `ProtectedRoute` gates all non-login routes
8. Logout clears tokens and redirects to login

---

## Common UI Patterns

### Page Structure
Most CRUD pages follow this pattern:
1. Page header with title + "Add New" button
2. Tab bar for sub-resources (e.g., Categories / Products / Stock Movements / Purchases)
3. Data table with status badges and action buttons
4. Modal form for create/edit
5. Delete confirmation dialog
6. Toast notifications (custom state-based, not a library)

### Data Fetching
- `useEffect` with `Promise.all` for parallel initial loads
- Loading spinners while data fetches
- `.catch(() => {})` swallow errors in fetch helpers (error shown via toast in submit handlers)

### Forms
- Controlled inputs using `useState` form object
- `setField(key, val)` helper for updates
- Form reset to `EMPTY_*` constants on create

### Nepali Dates
`NepaliDateField` component is used for Bikram Sambat date inputs where applicable (purchase dates, issue dates, etc.).
