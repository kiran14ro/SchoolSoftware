# Config ↔ API data fixes (2026-11-27)

A static audit compared every `GenericCRUDPage` config against the live API.
Findings were re-checked in the browser: some stale configs are shadowed by
dedicated pages, but the live mismatches below were real and are fixed.

## Live fixes

- **Payroll pages** (`generate-salary`, `bonus`, `festival-allowance`,
  `overtime`, `salary-history`, `payroll-report`): status badges used
  `draft/approved/paid` while `/hr/payslips/` returns `Draft / Generated / Paid /
  Cancelled`. Badge keys now match, and the real backend filters
  (`employee`, `status`, `month`, `year`) are exposed instead of form fields
  that were never sent. Verified: 160 slips (all `Paid`); choosing `Cancelled`
  correctly returns 0 rows.
- **Donations**: `Individual` and `Alumni` are not valid
  `Income.SOURCE_TYPE_CHOICES`. Both `DonationPage.tsx` and `incomeConfigs.ts`
  now offer only model-backed values (`Donor`, `Parent`, `Organization`,
  `Sponsor`, `Government`, `Student`, `Bank`, `Tenant`, `Customer`, `Other`).
- **Chart of Accounts** (`accountingConfigs.ts`): the `parent_name` column had
  no API field. `ChartOfAccountSerializer` now returns `parent_name`.
  Verified: 116 rows show parent names such as `Current Assets`.
- **Bank Reconciliation** (`bankConfigs.ts`): the `account_name` column had no
  API field. `BankReconciliationSerializer` now returns `account_name`. The
  table is empty because there are currently 0 reconciliation records — not
  because of a request error.
- **Depreciation** (`inventoryConfigs.ts`): the page now points to the real
  `/inventory/asset-depreciations/` endpoint, and that viewset is registered in
  `inventory/urls.py`. The model/serializer already provide `asset_name`,
  `purchase_price`, `depreciation_rate`, `depreciated_amount` and
  `current_value`. API returns 200 (0 records).
- **Print Voucher / Journal Entry**: status badges now use `Draft / Posted /
  Cancelled`, and `Amount` reads `total_amount` instead of `total_debit`.
  Verified: 90 vouchers, first row `VCH-000090 · Rs. 25,580 · Posted`.
- **Payment receipt configs**: stale `completed/pending/cancelled` badge keys
  replaced by the real `Active / Reversed` values.

## Shadowed-but-corrected configs

These configs are currently overridden by dedicated pages in `App.tsx` /
`SubPage.tsx`, so they were not causing visible bugs. They were still corrected
so reusing them cannot reintroduce bad data:

- `classWiseCollectionConfig` and `feeHeadReportConfig` now use the aggregated
  `/reports/collection/` keys (`by_class`, `by_fee_head`) instead of raw
  `/payments/` receipts.
- `cashBookReportConfig` / `bankBookReportConfig` reuse the dedicated cash/bank
  book endpoints with `responseKey: 'rows'`.
- `ledgerReportConfig` filters on `fiscal_year` / `account`; `fineReportConfig`
  uses `/reports/applied-fines/`; `auditReportConfig` uses action/model/module/
  method filters; `salaryReportConfig` uses the payslip filters.

## Verification

- `tsc --noEmit` passes.
- `python3 -m py_compile` passes on the edited backend files.
- Browser checks on all affected live pages show real rows/options, no API
  4xx/5xx and no console errors.
