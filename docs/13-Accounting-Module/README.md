# Volume 13: Accounting Module

## Overview

The Accounting Module provides the financial backbone of the school ERP. It implements a double-entry bookkeeping system with a Chart of Accounts, Vouchers (Receipt, Payment, Journal, Contra, Debit Note, Credit Note), Ledger Reports, Bank Reconciliation, and Bank Account management. Financial statements — Trial Balance, Income Statement, and Balance Sheet — are generated dynamically from posted voucher data.

The module is located at `backend/apps/accounting/`. All monetary values use `DecimalField(max_digits=15, decimal_places=2)`. Both Gregorian and Bikram Sambat (Nepali) dates are supported.

The frontend exposes a tabbed `AccountingPage` with sections for Chart of Accounts, Vouchers, Ledger, and Bank Reconciliation.

---

## Database Models

### ChartOfAccount

Represents an individual account in the Chart of Accounts. Supports hierarchical nesting via `parent` self-references. Group heads are abstract containers; only leaf (non-group) accounts receive voucher postings.

| Field              | Type                                | Description                                       |
|--------------------|-------------------------------------|---------------------------------------------------|
| name               | CharField(200)                      | Account name                                      |
| code               | CharField(20)                       | Unique short code (e.g. `4100`)                   |
| account_type       | CharField(20)                       | Choices: `Asset`, `Liability`, `Income`, `Expense`, `Equity` |
| parent             | ForeignKey('self', null)            | Parent account for hierarchy                      |
| is_group           | BooleanField                        | True = head/group, False = ledger leaf account    |
| description        | TextField                           | Account description                               |
| opening_balance    | DecimalField(15,2)                  | Opening balance for the fiscal year               |
| is_active          | BooleanField                        | Active flag                                       |
| created_at         | DateTimeField                       | Auto timestamp                                    |
| updated_at         | DateTimeField                       | Auto timestamp on update                          |

DB Table: `chart_of_accounts`
Ordering: `['code']`

Properties: `children` — recursive serialization of child accounts

---

### Voucher

The primary accounting document for recording financial transactions. Each voucher contains multiple `VoucherItem` lines that must balance (total debits = total credits) conceptually. Voucher numbers are auto-generated as `VCH-` + sequential zero-padded integer.

| Field              | Type                                | Description                                       |
|--------------------|-------------------------------------|---------------------------------------------------|
| voucher_no         | CharField(30)                       | Unique voucher number (auto-generated as `VCH-000001+`) |
| voucher_type       | CharField(20)                       | Choices: `Receipt`, `Payment`, `Journal`, `Contra`, `Debit Note`, `Credit Note` |
| date               | DateField                           | Gregorian voucher date                            |
| date_bs            | CharField(20)                       | Bikram Sambat date                                |
| fiscal_year        | ForeignKey('school.FiscalYear', null) | Financial year this voucher belongs to        |
| description        | TextField                           | Narration / description                           |
| total_amount       | DecimalField(15,2)                  | Total amount                                     |
| status             | CharField(10)                       | Choices: `Draft`, `Posted`, `Cancelled`           |
| created_by         | ForeignKey(settings.AUTH_USER_MODEL, null) | User who created the voucher              |
| approved_by        | ForeignKey(settings.AUTH_USER_MODEL, null) | User who posted/approved the voucher      |
| ref_no             | CharField(80)                       | External reference number                         |
| created_at         | DateTimeField                       | Auto timestamp                                    |
| updated_at         | DateTimeField                       | Auto timestamp on update                          |

Read-only on creation: `voucher_no`, `created_by`, `created_at`, `updated_at`

DB Table: `vouchers`
Ordering: `['-date', '-created_at']`

---

### VoucherItem

Individual line within a Voucher. Specifies which account is debited or credited and by how much. Optionally linked to a student for student-specific ledger tracking.

| Field              | Type                                | Description                                       |
|--------------------|-------------------------------------|---------------------------------------------------|
| voucher            | ForeignKey(Voucher)                 | Parent voucher                                   |
| account            | ForeignKey(ChartOfAccount)          | Account being debited/credited                   |
| debit              | DecimalField(15,2)                  | Debit amount                                     |
| credit             | DecimalField(15,2)                  | Credit amount                                    |
| narration          | CharField(200)                      | Line-level description                           |
| student            | ForeignKey('students.Student', null) | Linked student (optional)                       |

DB Table: `voucher_items`

---

### LedgerReport

Denormalised per-account, per-fiscal-year snapshot of account activity. Intended for fast ledger and trial-balance queries without recalculating from raw voucher items every time.

| Field              | Type                                | Description                                       |
|--------------------|-------------------------------------|---------------------------------------------------|
| account            | ForeignKey(ChartOfAccount)          | The account                                      |
| fiscal_year        | ForeignKey('school.FiscalYear', null) | Fiscal year                                   |
| opening_balance    | DecimalField(15,2)                  | Opening balance                                  |
| total_debit        | DecimalField(15,2)                  | Total debits in period                           |
| total_credit       | DecimalField(15,2)                  | Total credits in period                          |
| closing_balance    | DecimalField(15,2)                  | Closing balance                                  |
| last_updated       | DateTimeField                       | Last recalculated                                 |

Constraints: `unique_together = ['account', 'fiscal_year']`
DB Table: `ledger_reports`

---

### BankReconciliation

Reconciliation records for bank accounts — comparing bank statement balances against the book (ledger) balance.

| Field              | Type                                | Description                                       |
|--------------------|-------------------------------------|---------------------------------------------------|
| account            | ForeignKey(ChartOfAccount)          | Bank account (limited to Asset-type accounts)    |
| statement_date     | DateField                           | Gregorian statement date                          |
| statement_date_bs  | CharField(20)                       | Bikram Sambat statement date                      |
| bank_balance       | DecimalField(15,2)                  | Balance as per bank statement                     |
| book_balance       | DecimalField(15,2)                  | Balance as per books (ledger)                     |
| difference         | DecimalField(15,2)                  | `bank_balance - book_balance`                     |
| is_reconciled      | BooleanField                        | Whether reconciliation is confirmed               |
| reconciled_date    | DateField (null)                    | Date reconciliation was confirmed                 |
| reconciled_date_bs | CharField(20)                       | Bikram Sambat reconciled date                     |
| notes              | TextField                           | Reconciliation notes                             |
| created_at         | DateTimeField                       | Auto timestamp                                    |

DB Table: `bank_reconciliations`
Ordering: `['-statement_date']`

---

### AccountSeed

Singleton flag indicating whether the default Chart of Accounts has been seeded (bootstrapped) for the school.

| Field              | Type           | Description                               |
|--------------------|----------------|-------------------------------------------|
| seeded             | BooleanField   | True after initial seeding                 |
| created_at         | DateTimeField  | Auto timestamp                             |

DB Table: `account_seeds`

---

### BankAccount

School's registered bank accounts (distinct from ChartOfAccount entries — this table tracks physical bank credentials and metadata).

| Field              | Type                                | Description                                       |
|--------------------|-------------------------------------|---------------------------------------------------|
| bank_name          | CharField(200)                      | Name of bank                                      |
| account_name       | CharField(200)                      | Account title                                     |
| account_no         | CharField(100)                      | Unique account number                             |
| account_type       | CharField(20)                       | Choices: `savings`, `current`, `fixed_deposit`, `loan` |
| branch             | CharField(200)                      | Branch name/location                              |
| opening_balance    | DecimalField(15,2)                  | Balance at start of period                        |
| current_balance    | DecimalField(15,2)                  | Latest known balance                              |
| is_active          | BooleanField                        | Active flag                                       |
| notes              | TextField                           | Additional information                            |
| created_at         | DateTimeField                       | Auto timestamp                                    |
| updated_at         | DateTimeField                       | Auto timestamp on update                          |

DB Table: `bank_accounts`
Ordering: `['bank_name']`

---

## API Endpoints

All accounting endpoints are mounted under `/api/accounting/`.

### ChartOfAccountViewSet  —  `/api/accounting/chart-of-accounts/` (alias: `/api/accounting/accounts/`)

| Method | Path                          | Action                  | Notes                                  |
|--------|-------------------------------|-------------------------|----------------------------------------|
| GET    | `/chart-of-accounts/`         | List                    | Filter: `account_type`, `is_group`, `is_active`, `parent`; Search: `name`, `code`; Ordering: `code`, `name` |
| POST   | `/chart-of-accounts/`         | Create                  |                                        |
| GET    | `/chart-of-accounts/{id}/`    | Retrieve                | Nested `children` array included        |
| PUT    | `/chart-of-accounts/{id}/`    | Update                  |                                        |
| PATCH  | `/chart-of-accounts/{id}/`    | Partial update          |                                        |
| DELETE | `/chart-of-accounts/{id}/`    | Destroy                 |                                        |

Serializer serializes `children` recursively via `SerializerMethodField`.

---

### VoucherViewSet  —  `/api/accounting/vouchers/`

| Method | Path                           | Action                  | Notes                                  |
|--------|--------------------------------|-------------------------|----------------------------------------|
| GET    | `/vouchers/`                   | List                    | Filter: `voucher_type`, `status`, `date`, `fiscal_year`; Search: `voucher_no`, `description`, `ref_no`; Ordering: `date`, `created_at`, `voucher_no` |
| POST   | `/vouchers/`                   | Create                  | Uses `VoucherWriteSerializer` — accepts nested `items[]` |
| PUT    | `/vouchers/{id}/`              | Update                  | Uses `VoucherWriteSerializer`           |
| PATCH  | `/vouchers/{id}/`              | Partial update          | Uses `VoucherWriteSerializer`           |
| DELETE | `/vouchers/{id}/`              | Destroy                 |                                        |
| POST   | `/vouchers/{id}/post_voucher/` | Custom action           | Transitions status `Draft` → `Posted`; sets `approved_by` to current user; atomic |

`VoucherItem` creation/deletion is handled inside the serializer's `@transaction.atomic` `create` and `update` methods.

---

### VoucherItemViewSet  —  `/api/accounting/voucher-items/` (ReadOnly)

| Method | Path                           | Action                  | Notes                                  |
|--------|--------------------------------|-------------------------|----------------------------------------|
| GET    | `/voucher-items/`              | List                    | Filter: `voucher`, `account`, `student`; Ordering: `id` |
| GET    | `/voucher-items/{id}/`         | Retrieve                |                                        |

---

### LedgerReportViewSet  —  `/api/accounting/ledger-reports/` (alias: `/api/accounting/ledger/`)

Read-only viewset for pre-aggregated ledger data.

| Method | Path                      | Action                  | Notes                                  |
|--------|---------------------------|-------------------------|----------------------------------------|
| GET    | `/ledger-reports/` / `ledger/` | List                | Filter: `account`, `fiscal_year`; Ordering: `account`, `closing_balance` |
| GET    | `/ledger-reports/{id}/`   | Retrieve                |                                        |

---

### BankReconciliationViewSet  —  `/api/accounting/bank-reconciliations/` (alias: `/api/accounting/bank-reconciliation/`)

| Method | Path                                           | Action                  | Notes                                  |
|--------|-----------------------------------------------|-------------------------|----------------------------------------|
| GET    | `/bank-reconciliations/` / `bank-reconciliation/` | List              | Filter: `account`, `is_reconciled`; Ordering: `-statement_date` |
| POST   | `/bank-reconciliations/`                       | Create                  |                                        |
| GET    | `/bank-reconciliations/{id}/`                  | Retrieve                |                                        |
| PUT    | `/bank-reconciliations/{id}/`                  | Update                  |                                        |
| DELETE | `/bank-reconciliations/{id}/`                  | Destroy                 |                                        |

---

### BankAccountViewSet  —  `/api/accounting/bank-accounts/`

Standard CRUD. Filter: `account_type`, `is_active`; Search: `bank_name`, `account_name`, `account_no`.

### AccountSeedViewSet  —  `/api/accounting/account-seeds/`

Standard CRUD.

---

### TrialBalanceView  —  `GET /api/accounting/reports/trial-balance/`

Generates a **Trial Balance** report from posted voucher items and account opening balances.

Query params: `fiscal_year` (optional integer)

Response:
```json
{
  "accounts": [
    {
      "account_code": "4100",
      "account_name": "Tuition Fee Income",
      "account_type": "Income",
      "debit": "0.00",
      "credit": "500000.00"
    }
  ],
  "total_debit": "1200000.00",
  "total_credit": "1200000.00"
}
```

Logic: For each non-group active account, sums debit/credit from all `VoucherItem` entries posted under that account (optionally filtered by fiscal year). Adds `opening_balance`. Applies normal balance logic (Assets/Expenses debit-positive, Liabilities/Income/Equity credit-positive). Zero-balance accounts with no opening balance are excluded.

---

### IncomeStatementView  —  `GET /api/accounting/reports/income-statement/`

Generates an **Income Statement** (Profit & Loss) by aggregating all income and expense accounts.

Query params: `fiscal_year` (optional integer)

Response:
```json
{
  "total_income": "5000000.00",
  "total_expense": "3500000.00",
  "gross_profit": "1500000.00",
  "net_profit": "1500000.00",
  "status": "Profit"
}
```

Logic: Sums all credit minus debit plus opening balance for each income and expense account. Produces net profit/loss.

---

### BalanceSheetView  —  `GET /api/accounting/reports/balance-sheet/`

Generates a **Balance Sheet** by aggregating Asset, Liability, and Equity account balances.

Query params: `fiscal_year` (optional integer)

Response:
```json
{
  "total_assets": "6000000.00",
  "total_liabilities": "2500000.00",
  "total_equity": "3500000.00",
  "total_liabilities_equity": "6000000.00"
}
```

Logic: Assets and Expenses use debit-balance formula; Liabilities, Income, and Equity use credit-balance formula. All sums come from posted vouchers.

---

## Key Features

### Double-Entry Voucher Posting

Vouchers enforce the double-entry principle: every `VoucherItem` line specifies either debit or credit against a `ChartOfAccount`. The `post_voucher` action transitions a voucher from `Draft` to `Posted` and stamps it with the approving user. Only posted vouchers are included in financial report calculations.

### Chart of Accounts Hierarchy

Accounts can be organized in a tree via `parent` / `children` recursive relationships. `is_group=True` marks head accounts that collect sub-accounts. Only `is_group=False` (ledger) accounts can have voucher items posted against them.

### Bank Reconciliation

The `BankReconciliation` model tracks the difference between bank statement balances and book balances. `difference` is stored explicitly for reporting. When `is_reconciled=True`, the reconciliation is considered confirmed.

### Financial Reports

Three read-only report views are exposed as dedicated endpoints:
- **Trial Balance** — per-account debit/credit summary
- **Income Statement** — income vs expense summary with profit/loss
- **Balance Sheet** — assets vs liabilities+equity

All three accept optional `fiscal_year` filtering.

---

## Admin Configuration

Registered in `backend/apps/accounting/admin.py`:

- **ChartOfAccount**: list_display `[code, name, account_type, is_group, is_active]`, filters `[account_type, is_group, is_active]`, search `[code, name]`, ordering `['code']`
- **Voucher**: inlines `[VoucherItemInline]`, list_display `[voucher_no, voucher_type, date, total_amount, status]`, filters `[voucher_type, status, date]`, readonly_fields `[voucher_no, created_at, updated_at]`
- **VoucherItem**: list_display `[voucher, account, debit, credit]`, filters `[account]`
- **LedgerReport**: list_display `[account, fiscal_year, opening_balance, total_debit, total_credit, closing_balance]`
- **BankReconciliation**: list_display `[account, statement_date, bank_balance, book_balance, is_reconciled]`
- **BankAccount**: list_display `[bank_name, account_name, account_no, account_type, current_balance, is_active]`
- **AccountSeed**: list_display `[seeded, created_at]`

---

## Frontend Pages

### AccountingPage  (`src/pages/AccountingPage.tsx`)

A single page with a tabbed interface:

| Tab          | Internal Component          | Purpose                                           |
|--------------|-----------------------------|---------------------------------------------------|
| accounts     | `ChartOfAccountsTab`        | CRUD table for Chart of Accounts with modal form   |
| vouchers     | `VouchersTab`               | CRUD table for vouchers with multi-line item editor and "Post" action |
| ledger       | `LedgerTab`                 | Read-only ledger report grid; filtered by fiscal year |
| bankrec      | `BankReconciliationTab`     | CRUD table for bank reconciliations with difference display |

**ChartOfAccountsTab:**
- Fetches `accountingApi.accounts.list({ page_size: 500 })`
- Modal form: name, code, type dropdown (Asset/Liability/Income/Expense/Equity), parent dropdown (group accounts only), opening_balance, is_group toggle, is_active toggle, description textarea
- Supports create, edit, delete

**VouchersTab:**
- Fetches vouchers and accounts in parallel
- Modal form: voucher_type dropdown, date, ref_no, description, plus dynamic VoucherItems (add/remove lines each with account, debit, credit, narration)
- Shows computed Total Debit, Total Credit, and Balanced/Diff indicator
- {" "}"Post" button calls `accountingApi.postVoucher(id)` for draft vouchers

**LedgerTab:**
- Fetches ledger and fiscal years in parallel
- Fiscal year selector dropdown (auto-selects current year)
- Table: Code, Account, Opening Balance, Total Debit, Total Credit, Closing Balance
- Footer row totals

**BankReconciliationTab:**
- Fetches reconciliations and Asset-type accounts
- Modal form: account (asset only), statement date, bank_balance, book_balance — computes and shows difference in real time

---

## Related Modules

- **Payments** (`apps/payments`) — Payment records may link to vouchers via `ref_no`
- **Fees** (`apps/fees`) — Invoice amounts feed into voucher creation
- **School** (`apps.school`) — `FiscalYear` foreign key
- **Students** (`apps.students`) — `VoucherItem.student` link
