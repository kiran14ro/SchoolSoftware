# Print Report Pages — Gap Audit

**Date:** 2026-11-27
**Scope:** `/reports/print-invoice`, `/reports/print-voucher`, `/reports/print-salary-slip`, `/reports/print-ledger`, `/reports/print-reports`
**Running app:** `http://localhost:3001` (Vite dev server), API `http://localhost:8000`
**Method:** live browser DOM + API response inspection, then source trace.
**Code changes:** print actions and column/data fixes were applied to all five
pages; this file records both the original gaps and the verified fixes.

---

## 1. Common root cause (all five pages)

At audit time all five "Print …" pages were one-line clones in
`frontend/src/pages/configs/reportConfigs.ts`, e.g.:

```ts
export const printInvoiceConfig: PageConfig = { ...feeInvoiceConfig, title: 'Print Invoice', subtitle: 'Find and print fee invoices' , readOnly: true };
export const printVoucherConfig: PageConfig = { ...journalEntryConfigPage, ... readOnly: true };
// ... etc
```

They are resolved through `configModules` in
`frontend/src/pages/SubPage.tsx:198-203` and rendered by
`frontend/src/components/GenericCRUDPage.tsx`.

`GenericCRUDPage` had **no** `onPrint`, `rowActions` or `onRowClick` hook
(interface at `GenericCRUDPage.tsx:43-73`). When `readOnly` is true:

- the Actions column and `<RowActions>` are hidden (table code ~324-405),
- the Add button is hidden (toolbar ~299-307),
- form/delete modals are disabled,
- table rows have `onClick: undefined` (verified in the browser React props).

**Initial result:** every page was a read-only list labelled "Print …" with no
way to print anything; clicking a row did nothing. An optional
`PageConfig.onPrint` row action has since been added to `GenericCRUDPage` and
wired into **all five** configs (see section 3). Row click is still a no-op;
printing is a dedicated toolbar/row button.

Other shared gaps:

| Gap | Evidence |
|---|---|
| Stat cards `Next` / `Previous` always show `—` | Live DOM on all five pages |
| Client-side search only, over the first 3 columns | `GenericCRUDPage.tsx:212-216` |
| `fields` in the configs are inert — they only feed the Add/Edit modal, which `readOnly` hides | `GenericCRUDPage.tsx:139-154, 410-487` |
| No school letterhead / signature / footer on the **list pages** | No `schoolSetup.getProfile()` call in the routes themselves. The salary-slip print window now fetches the profile; the invoice PDF still lacks letterhead (`pdf_utils.py:25-30`) |
| `/reports/*` is ADMIN + ACCOUNTANT only | `frontend/src/App.tsx:252` |
| Nav links exist for all five | `frontend/src/components/Layout.tsx:301-306` |
| No console errors | Browser console check on all five (only React Router v7 future-flag warnings) |

---

## 1b. Backend print/PDF endpoint inventory (source-verified)

| Domain | Endpoint / capability | Evidence | Used by these routes? |
|---|---|---|---|
| Invoice | `GET /api/fees/invoices/{id}/pdf/` exists (real printable PDF) | `backend/apps/fees/views.py:493-505`, generator `backend/apps/reports/pdf_utils.py:13-74` | **No** — only `InvoiceDetailPage.tsx:43-56,143-146` calls it. PDF has no letterhead/signature (`pdf_utils.py:25-30`). |
| Payment receipt | `GET /api/payments/{id}/receipt/` authoritative snapshot | `backend/apps/payments/views.py:251-256` | Only the already-fixed Print Receipt / Reprint Receipt flow. |
| Voucher | No print/PDF/detail-print action; only POST `post_voucher` / `reverse` | `backend/apps/accounting/views.py:94-136`, `urls.py:19` | N/A — no endpoint to call. |
| Ledger | Read-only summary, no print action; supports `account`, `fiscal_year` | `backend/apps/accounting/views.py:146-150`, `serializers.py:132-138` | N/A |
| Payslip list | No `/pdf/` or `/print/` action; batch figures endpoint exists | `backend/apps/hr/views.py:527-646`, `:2256-2257`, `frontend/src/api/index.ts:740-746` | No — printing is done client-side elsewhere. |
| Reports / collections | No print/PDF route; aggregated `/reports/collection/` exists | `backend/apps/reports/urls.py:6-14`, `views.py:267-372` | No — raw `/payments/` is used instead. |

Role gate: frontend `/reports/*` is ADMIN/ACCOUNTANT (`App.tsx:252`); backend default is only `IsAuthenticated` (`backend/config/settings.py:160-166`), except the payslip API which is also admin/accountant (`backend/apps/hr/views.py:527-537`).

Proof that the wiring pattern works: `printReceiptConfig` is still listed in `configModules` (`SubPage.tsx:198`) but is shadowed by the dedicated `lazyPageMap` entry (`SubPage.tsx:60-62`, map checked at `:252-255`). The other five have no such entry.

---

## 2. Per-page findings

### 2.1 `/reports/print-invoice`

- **Config:** `printInvoiceConfig` (`reportConfigs.ts:179`) ← `feeInvoiceConfig`
  (`feeConfigs.ts:62-84`), `readOnly: true`.
- **Endpoint:** `GET /api/fees/invoices/?page_size=1000` (76 records observed).
- **API actually returns:** `invoice_no`, `student_name`, `class_name`,
  `total_amount`, `net_amount`, `amount_paid`, `balance`, `status`,
  `issue_date`, `due_date`, `items[]`, `academic_year_name`, `section_name`.
- **Field mismatch (found, then fixed):** source config expected
  `invoice_number`, `grand_total`, `balance_due` (`feeConfigs.ts:73, 76, 78`),
  which the API does not return. Before the fix, browser row 1 showed
  `? | — | Abishek B.K. | Ten | Rs. 0.00 | Rs. 0.00 | Rs. 0.00 | unpaid`.
  `printInvoiceConfig.columns` is now overridden with `invoice_no`,
  `total_amount`, `amount_paid`, `balance`; row 1 now correctly shows
  `INV-001099 | Rs. 55,300.00 | Rs. 0.00 | Rs. 55,300.00`.
- **Print action (FIXED):** added `PageConfig.onPrint` to `GenericCRUDPage.tsx`
  (Actions column is now shown for read-only configs that define it) and a
  🖨️ Print button per row. `frontend/src/utils/printInvoicePdf.ts` fetches
  `GET /api/fees/invoices/{id}/pdf/` with the Bearer token and opens a
  print-ready popup with an auto-print attempt and a manual Print button;
  falls back to download if popups are blocked. Verified: 76 print buttons,
  PDF request `/api/fees/invoices/1105/pdf/` returned 200, no console errors.
- **Backend PDF still lacks letterhead/signature:**
  `backend/apps/reports/pdf_utils.py:25-30`.
- **Backend filter bug (still open):** `paid` and `partial` both map to
  `amount_paid > 0`; every other status (including `overdue`) maps to
  `amount_paid = 0` (`backend/apps/fees/views.py:478-483`; real choices in
  `models.py:98-101`).
- **Hidden year scoping (still open):** backend defaults to the active academic
  year unless `academic_year` or `all_years=true` is passed (`views.py:484-490`).
- **Filters present:** status only (All / Unpaid / Partial / Paid / Overdue).
  Backend supports `student`, `academic_year`, `student__current_class` and
  search (`views.py:291-293`), none of which are exposed here.
- **Still missing:** on-screen invoice detail/preview, issue/due date column,
  line items, student/class/year/date filters, letterhead/signature in PDF.
- **Other reusable code:** `FeeInvoicePage.tsx:459` has a `🖨️ Print` button;
  `StudentInvoiceDetailPage.tsx` and `InvoiceDetailPage.tsx` render full detail.

### 2.2 `/reports/print-voucher`

- **Config:** `printVoucherConfig` (`reportConfigs.ts:180`) ←
  `journalEntryConfigPage` (`accountingConfigs.ts:43-83`), `readOnly: true`.
- **Endpoint:** `GET /api/accounting/vouchers/?page_size=1000` (90 records).
- **API actually returns:** `voucher_no`, `voucher_type`, `date`,
  `description`, `total_amount`, `status`, `ref_no`, and
  `items[] { account, debit, credit, narration }`.
- **Field mismatch (visible bug):** columns expect `total_debit` and
  `total_credit` (`accountingConfigs.ts:78-79`) — API has neither, so Debit
  and Credit columns show `Rs. 0.00` for every row even when
  `items[].debit/credit` contain real amounts (e.g. VCH-000090 = 25,580).
- **Bad filter option:** `VOUCHER_TYPES` includes `Opening`
  (`accountingConfigs.ts:11-17`) but backend choices are Receipt / Payment /
  Journal / Contra / Debit Note / Credit Note (`backend/apps/accounting/models.py:35-43`).
  The write payload rewrites `Opening` → `Journal` (`accountingConfigs.ts:65`),
  but the filter sends `Opening` verbatim and can never match.
- **Badge mismatch:** config uses lowercase `draft`/`posted`
  (`accountingConfigs.ts:80`), backend returns `Draft`/`Posted`/`Cancelled`
  (`models.py:44-48`); custom `badgeColors` lookup does not lowercase.
- **Filters present:** voucher type dropdown only. Backend supports
  `voucher_type`, `status`, `date`, `fiscal_year` (`backend/apps/accounting/views.py:70-74`).
- **Print action (FIXED earlier in this session):** inline `printVoucher()` in
  `reportConfigs.ts:235-276` builds a print-ready document from `items[]`
  (account, description, debit, credit), with totals and three signature lines.
  `printVoucherConfig` now has `onPrint` (`reportConfigs.ts:278-292`). Verified:
  90 print buttons; click produced a 4,077-char print window with table, totals
  and `window.print()`, no console errors.
- **Still missing:** in-page voucher detail/preview, date range, fiscal-year /
  account / status / reference filters, school letterhead, hiding Cancelled
  vouchers. No backend print endpoint exists.

### 2.3 `/reports/print-salary-slip`

- **Config:** `printSalarySlipConfig` (`reportConfigs.ts:181`) ←
  `salarySlipConfig` (`salaryConfigs.ts:185-195`), `readOnly: true`.
- **Endpoint:** `GET /api/hr/payslips/?page_size=1000` (160 records).
- **API actually returns:** `payslip_no`, `employee_name`, `month`, `year`,
  `basic_salary`, `allowances{}`, `deductions{}`, `deduction_lines[]`,
  `total_allowances`, `total_deductions`, `gross_pay`, `net_pay`, `status`,
  `payment_date`, `payment_date_bs`, `payment_mode`, `transaction_id`,
  `remarks`.
- **Columns (FIXED):** `printSalarySlipColumns` in `reportConfigs.ts` now shows
  `payslip_no` first and renders month as a Nepali name. Before the fix the
  table showed a bare month number and no payslip number. Verified row 1:
  `PS-208308-EMP0018 | Laxmi Gurung | Mangsir | 2083 | Rs. 28,000.00 | Rs. 26,000.00 | Paid`.
  Badge colors now cover both API casing and legacy lowercase values, including
  `Generated` which previously had no color.
- **Print action (FIXED):** new `frontend/src/utils/printSalarySlipReport.ts`
  claims the popup in the click gesture, then fetches school profile,
  `/api/hr/payslips/?employee={id}&page_size=100` and `/api/hr/employees/{id}/`
  (employee fetch is best-effort), and calls `printEmployeeStatement()`
  (`printPayslip.ts:971-1036`) — the same letterhead-aware document used by
  `PayrollPage.printTeacher` (`PayrollPage.tsx:2349-2384`). Cancelled slips are
  filtered out by that utility. `printSalarySlipConfig.onPrint` is wired.
  Verified: 160 print buttons; click produced a 28,884-char print window with
  letterhead, the employee name, `Mangsir`, `26,000`, a slip and signature block;
  all three APIs returned 200 and no console errors.
- **Still missing:** in-page preview, employee/month/year/status filters,
  date range, payment date/mode and allowance/deduction columns.
  `fields` (employee, month, year) remain inert on this read-only page.

### 2.4 `/reports/print-ledger`

- **Config:** `printLedgerConfig` (`reportConfigs.ts`) ← `ledgerConfig`
  (`accountingConfigs.ts:85-100`), `readOnly: true`.
- **Endpoint:** `GET /api/accounting/ledger/?page_size=1000` (22 records).
- **API actually returns:** `account`, `account_code`, `account_name`,
  `account_type`, `fiscal_year`, `fiscal_year_name`, `opening_balance`,
  `total_debit`, `total_credit`, `closing_balance`, `last_updated`.
- **Field mismatch (FIXED):** the audit found columns reading `account_code`
  and `account_name` that the API did not return (`?` / `—` in all rows).
  Both are now returned by the ledger serializer, and the live table shows
  real values such as `3.1.1 / Admission Fee` and `11300 / Bank Accounts`.
- **Print action (FIXED):** `printLedger()` builds a general-ledger document
  with all filtered rows, a TOTAL row and signature block. It is wired both as
  a per-row 🖨️ Print action and a toolbar 🖨️ Print All. Verified in the
  browser: 22 rows in the generated document, totals computed from real API
  values, no console errors.
- **Filters present:** fiscal year dropdown only (valid — backend supports
  `fiscal_year`), but backend also supports `account`
  (`backend/apps/accounting/views.py:149`) which is not exposed.
- **Still missing:** account filter, date range, transaction-level drill-down
  (the endpoint is a per-account summary), school letterhead. Row click is a
  no-op; use the Print action.

### 2.5 `/reports/print-reports`

- **Config:** `printReportsConfig` (`reportConfigs.ts`) ←
  `dailyCollectionReportConfig` (`reportConfigs.ts:33-67`), `readOnly: true`.
- **Endpoint:** `GET /api/payments/?page_size=1000` (3 records) — raw fee
  receipts, not a report aggregate.
- **Columns (FIXED):** date (BS), receipt no, student, admission no, class,
  amount, mode, received by. A TOTAL row is included in the print document.
- **Wrong filter key (FIXED):** the inherited `class_room` key was replaced by
  the backend's `student__current_class` (`payments/views.py:26`); a section
  filter and `payment_mode` dropdown were added as well.
- **Empty-by-default bug (FIXED):** the inherited
  `defaultParams: { date_bs_from: today, date_bs_to: today }` made this general
  print page show zero receipts on any quiet day. The override now uses
  `defaultParams: {}`; date inputs remain available to narrow the range.
- **Print action (FIXED):** 🖨️ Print All generates a collection report with a
  total row. Verified: 3 rows on screen and 3 in the generated document, first
  row `2083-08-03 · PAY-000081 · Aarav Thapa · 28900`, no console errors.
- **Still open:** this is a raw receipt list, not the aggregated
  Billed/Discount/Fine/Collected/Due report; no report-type selector, no
  export, no school profile on the document, and reversed payments are not
  hidden. Aggregated alternatives already exist in `monthlyCollectionConfig`
  and `yearlyCollectionConfig` (`/reports/collection/`,
  `responseKey: 'monthly_summary'`).

---

## 3. Recommended reuse / fix order

| Page | Best existing implementation to reuse | Work needed |
|---|---|---|
| Print Receipt | `PrintReceiptPage.tsx` → `ReprintReceiptPage.tsx` | **Done** — already wired to `/reports/print-receipt` |
| Print Invoice | Backend `/api/fees/invoices/{id}/pdf/` (`fees/views.py:493-505`) via new `utils/printInvoicePdf.ts`; `InvoiceDetailPage.tsx:43-56` as reference | **Print button + column keys DONE** (76 buttons, PDF 200). Still open: letterhead/signature, richer filters, backend status-filter bug |
| Print Salary Slip | `printPayslip.ts` — `printEmployeeStatement` (`:971-1036`); `PayrollPage.printTeacher` (`PayrollPage.tsx:2349-2384`); new `utils/printSalarySlipReport.ts` | **Print button + columns DONE** (160 buttons, letterhead-aware statement, APIs 200). Still open: filters, in-page preview |
| Print Reports | Inline print document in `reportConfigs.ts` via `utils/printHtml.ts` | **Print button DONE** (3 rows verified), filter key and default date range fixed. Still open: aggregated report, school profile, reversed filtering |
| Print Ledger | `utils/printHtml.ts` + ledger serializer `account_code`/`account_name` | **Print button + columns DONE** (22 rows + totals verified). Still open: account filter, letterhead |
| Print Voucher | Inline `printVoucher()` in `reportConfigs.ts:235-276`; `ReprintReceiptPage` preview shell + `SignatureBlock` for future work | **Print button DONE** (90 buttons, print window verified). Still open: letterhead, filters, in-page preview |

---

## 4. Verification snapshot (live)

| Route | Records | Headers seen | Print buttons | Row click | Explicit filter control |
|---|---|---|---|---|---|
| print-invoice | 76 | #, Invoice #, Student, Class, Total, Paid, Balance, Status, Actions | **76** (after fix) | no-op | Status |
| print-voucher | 90 | #, Voucher #, Date (BS), Type, Description, Amount, Status, Actions | **90** (after fix) | no-op | Voucher type |
| print-salary-slip | 160 | #, Payslip #, Employee, Month, Year, Gross, Net, Status, Actions | **160** (after fix) | no-op | none |
| print-ledger | 22 | #, Code, Account, Opening, Debit, Credit, Closing, Actions | **23** (22 rows + Print All) | no-op | Fiscal year |
| print-reports | 3 | #, Date (BS), Receipt No, Student, Admission No, Class, Amount, Mode, Received By | **1** (Print All) | no-op | Date from/to, Academic year, Class, Section, Mode |

All five also show `Count` = record count and `Next` / `Previous` = `—`.

---

## 5. Notes

- `/Users/alex/Documents/Default Project/schoolsoftware-preview` is only a
  stale built preview; the running source is
  `/Users/alex/C/schoolSoftware/frontend`.
- The initial audit was read-only. Afterwards the user asked for the print
  pages to be fixed, so these source files were changed:
  - `frontend/src/components/GenericCRUDPage.tsx` — optional `onPrint` row action
  - `frontend/src/utils/printInvoicePdf.ts` — new invoice PDF/print helper
  - `frontend/src/utils/printSalarySlipReport.ts` — new payslip print helper
  - `frontend/src/pages/configs/reportConfigs.ts` — `onPrint` + column fixes for
    all five report pages, plus `print-reports` filter/default fixes
  - `frontend/src/utils/printHtml.ts` — shared print-window helper with a
    hidden-iframe fallback for browsers that block popups
  - Earlier, the same session also wired `/reports/print-receipt` to
    `PrintReceiptPage.tsx` / `ReprintReceiptPage.tsx`.
- All five pages now have working print actions. Where popups are blocked, the
  generated document is written into a hidden iframe instead of failing with
  an alert; verified the ledger (22 rows + totals) and collection report
  (3 rows + total) render there with real API data.
- `tsc --noEmit` passes after each change; no console errors were seen in the
  browser verification of the fixed pages.
- The git working tree already had many unrelated modifications before this work.

---

## 6. `/reports/voucher-report` redesign (separate request)

The old page was the generic read-only table: `Academic Year` + `Class` filters
(neither relevant to accounting vouchers), six columns, `Next`/`Previous` = `—`,
and no drill-down. It now uses a dedicated page.

- **New page:** `frontend/src/pages/VoucherReportPage.tsx`, mapped ahead of the
  generic config in `SubPage.tsx` `lazyPageMap`.
- **Real data:** `GET /api/accounting/vouchers/?page_size=1000` plus
  `/accounting/accounts/`, `/school/fiscal-years/` and `/school/school-profile/1/`.
  Each row now shows voucher no, BS date, type, description, payment method,
  account names from `items[]`, debit, credit, status, ref no and created-by.
- **Useful filters:** type, status, fiscal year, account (matches `items[].account`),
  BS from/to date range and full search over voucher no / ref / description /
  account name. Verified: type `Receipt` narrows 90 → 86 (API confirms
  86 Receipt + 4 Journal).
- **Summary:** stat cards (vouchers, posted, cancelled, total debit/credit),
  per-type totals, and a totals row that reports Balanced / Out of balance.
- **Drill-down:** clicking a row expands its account-wise lines (code, account,
  narration, debit, credit); per-row 🖨️ button reuses `printVoucher()`.
- **Print:** "Print Report" opens a print-ready window with school letterhead,
  active filters, summary cards, all filtered rows, totals and signature lines.
  Verified: 30,413-char document with 87 rows, no console errors.
- **Source changes:** new `VoucherReportPage.tsx`; `printVoucher()` exported from
  `reportConfigs.ts`; route added to `SubPage.tsx`. `tsc --noEmit` passes.
