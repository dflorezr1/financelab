# Personal Finance data model

This document defines the Personal Finance persistence model and first-phase
ledger behavior. The domain, SQLAlchemy persistence, Alembic migrations, application services,
versioned REST endpoints, and user interface are implemented. Income and
expense movements use workspace-managed ledger accounts which are hidden from
the user's financial-account list.

## Scope and module boundary

Personal Finance owns its workspace-scoped accounts, categories, journal
entries, and postings. `Currency` is a reference entity used by the module.
Financial values and accounting rules remain domain concepts; PostgreSQL and
SQLAlchemy are persistence choices, not dependencies of those rules.

The model uses PostgreSQL `UUID` identifiers and SQLAlchemy 2-compatible types:
`Uuid(as_uuid=True)`, `Numeric(24, 8)`, `Date`, and timezone-aware
`DateTime(timezone=True)`. Monetary values are represented in Python as
`Decimal`, never `float`. All six entities use UUID primary keys; the ISO
currency code is a unique natural key.

## ER diagram

<!-- mermaid-checked: every attribute is `<type> <name> [<key>] ["<description>"]` with at most one of PK/FK/UK, no \n in descriptions, no {} in descriptions, every relationship label is double-quoted -->
```mermaid
erDiagram
    Currency ||--o{ Workspace : "sets functional currency"
    Currency ||--o{ Account : "denominates"
    Currency ||--o{ Posting : "denominates"
    Workspace ||--o{ Account : "owns"
    Workspace ||--o{ Category : "owns"
    Workspace ||--o{ MonthlyBudget : "owns"
    Workspace ||--o{ JournalEntry : "owns"
    Workspace ||--o{ Posting : "owns"
    Account ||--o{ Posting : "receives"
    JournalEntry ||--|{ Posting : "contains"
    JournalEntry ||--o| JournalEntry : "is reversed by"
    Account o|--o{ JournalEntry : "is initialized by"
    Category o|--o{ Posting : "classifies"
    Category ||--o{ MonthlyBudget : "sets monthly limit"

    Workspace {
        uuid id PK
        string name
        uuid functional_currency_id FK
        string timezone
        timestamptz created_at
        timestamptz updated_at
    }
    Currency {
        uuid id PK
        string code UK
        string name
        smallint minor_unit
        boolean enabled
    }
    Account {
        uuid id PK
        uuid workspace_id FK
        string name
        string account_type
        string account_subtype
        string institution
        uuid currency_id FK
        timestamptz archived_at
        timestamptz created_at
        timestamptz updated_at
    }
    Category {
        uuid id PK
        uuid workspace_id FK
        string name
        string kind
        timestamptz archived_at
        timestamptz created_at
        timestamptz updated_at
    }
    MonthlyBudget {
        uuid id PK
        uuid workspace_id FK
        uuid category_id FK
        date month
        numeric amount
        timestamptz created_at
        timestamptz updated_at
    }
    JournalEntry {
        uuid id PK
        uuid workspace_id FK
        uuid reversal_of_id FK
        uuid opening_account_id FK
        uuid idempotency_key UK
        string request_fingerprint
        date effective_date
        string description
        timestamptz created_at
    }
    Posting {
        uuid id PK
        uuid workspace_id FK
        uuid journal_entry_id FK
        uuid account_id FK
        uuid category_id FK
        uuid currency_id FK
        numeric amount
        timestamptz created_at
    }
```

In the relational schema, each workspace-owned entity also has a unique
`(workspace_id, id)` key. `Account` additionally has a unique
`(workspace_id, id, currency_id)` key. Foreign keys from `Posting` to
`Account`, `JournalEntry`, and optional `Category` include `workspace_id`;
the account reference also includes `currency_id`. These constraints prevent
cross-workspace references and ensure a posting uses its account's currency.
The diagram shows the entity relationships, while the composite-key detail is
expressed here. `Posting.category_id` is nullable.

## Entities and constraints

| Entity | Important fields and meaning |
| --- | --- |
| `Workspace` | `id UUID`; display `name`; `functional_currency_id` references `Currency`; IANA `timezone`; `created_at` and `updated_at` as UTC instants. The initial functional currency is EUR. |
| `Currency` | UUID `id`; unique ISO 4217 `code`; `name`; `minor_unit`; `enabled`. EUR is the only enabled currency initially. Other known currencies may be represented but cannot be used operationally until explicitly enabled. |
| `Account` | Workspace-scoped `id`; `name`; `account_type` (`asset`, `liability`, `equity`, `income`, or `expense`); nullable `account_subtype` (`cash`, `checking`, `savings`, `brokerage`, `credit_card`, `loan`, `mortgage`, `opening_balance`, or `other`); `is_internal` marks module-managed ledger accounts; optional free-text `institution`; `currency_id`; nullable `archived_at`; creation/update instants. Account type determines its normal balance side. Subtype values must be compatible with the account type; `mortgage` is a liability subtype. |
| `Category` | Workspace-scoped `id`; `name`; `kind` (`income` or `expense`); nullable `archived_at`; creation/update instants. A category is attached only to a posting on a matching income/expense account. |
| `MonthlyBudget` | Workspace-scoped `id`; expense `category_id`; `month` is the first calendar day of the budget month; positive EUR `amount`; creation/update instants. `(workspace_id, category_id, month)` is unique. |
| `JournalEntry` | Workspace-scoped `id`; nullable `reversal_of_id` references an original entry in the same workspace; nullable `opening_account_id` identifies the account initialized by an opening-balance entry; workspace-scoped `idempotency_key` and request fingerprint; `effective_date` is a calendar date, not a timestamp; description; `created_at` is a UTC instant. A persisted entry is complete and posted; drafts are not ledger entries. |
| `Posting` | Workspace-scoped `id`; references its entry, account, optional category, and currency; signed `amount NUMERIC(24,8)`; `created_at` UTC instant. Positive means debit and negative means credit. |

Use composite foreign keys for workspace-owned references, and unique
constraints for `(workspace_id, id)` and any workspace-local natural keys
(such as account or category names, if product requirements later require
uniqueness). Foreign-key deletion should be restrictive for ledger history;
archive records rather than cascading deletion. Currency UUIDs are global
reference keys and ISO codes are unique.

Recommended query indexes:

- `Account(workspace_id, archived_at)` for workspace account lists and active
  account selection. The unique `(workspace_id, id)` key supports scoped
  account lookups.
- `JournalEntry(workspace_id, effective_date DESC, id DESC)` for a workspace
  ledger ordered by effective date.
- `Posting(workspace_id, account_id, journal_entry_id)` for account history
  and balance aggregation, plus `Posting(workspace_id, journal_entry_id)` for
  loading all lines of an entry.
- A partial unique index on `JournalEntry(workspace_id, reversal_of_id)`
  where `reversal_of_id IS NOT NULL` to prevent applying a second full
  reversal to the same entry.
- A unique constraint on `(workspace_id, idempotency_key)` so retries cannot
  create duplicate financial operations in one workspace.
- `MonthlyBudget(workspace_id, month)` for monthly budget retrieval and a
  unique `(workspace_id, category_id, month)` key to prevent duplicate limits.

The storage scale of eight decimal places is not an implicit rounding policy.
`Currency.minor_unit` records the currency's conventional scale, but any
rounding point and mode must be defined by the relevant operation before
implementation. PostgreSQL `NUMERIC` and Python `Decimal` preserve exact
decimal arithmetic within the declared precision.

## Accounting invariants

1. **Atomic entry:** inserting a `JournalEntry` and all its `Posting` rows is a
   single database transaction. An entry is not visible as committed until
   the complete operation succeeds. The database records the creating
   transaction identifier internally and rejects postings added in a later
   transaction.
2. **At least two postings:** every committed journal entry has two or more
   postings. Zero-value postings are rejected.
3. **Balanced entry:** debit-positive, credit-negative signed amounts sum to
   exactly zero for each currency in an entry. Initially all enabled accounts
   and postings use EUR, so this is also the sum of the entry's amounts.
4. **Valid references:** every posting's account, entry, category (if present),
   and currency belong to the same workspace where applicable. A posting's
   currency must match its account's currency. The application rejects
   currencies that are not enabled; database-side enforcement should be added
   if writes can bypass the application boundary.
5. **Account/category consistency:** a category is optional, but when present
   its kind must match the posting account type (`income` or `expense`).
   Categories do not classify ordinary transfers between balance-sheet
   accounts.
6. **Ledger history:** committed entries and postings are append-only.
   Corrections use a new compensating/reversal entry, preserving the original
   audit trail. A reversal must negate the original posting multiset exactly,
   including account, currency, category UUID, amount, and multiplicity. Its
   `effective_date` cannot precede the original's. An entry cannot reverse
   another reversal or be fully reversed more than once. Archived accounts
   and categories remain referable for historical postings and reversals but
   cannot receive ordinary new postings or classifications.
7. **Derived balances:** no stored balance is authoritative. An account's
   debit-positive balance is `SUM(Posting.amount)`; a user-facing normal
   balance is that sum for debit-normal accounts and its negation for
   credit-normal accounts. Reports aggregate the same ledger data and apply
   explicit date boundaries.
8. **Workspace isolation:** all reads and writes are scoped to the authorized
   workspace. Composite foreign keys enforce referential isolation in the
   database; they do not replace authentication or authorization.
9. **Idempotent operations:** every application-level financial write supplies
   a UUID idempotency key. The key is unique per workspace and is stored with
   a canonical request fingerprint. Repeating the same key and payload returns
   the original entry; reusing the key with a different payload is a conflict.
   Workspace row locking serializes concurrent retries before lookup/insert.
10. **Opening balances:** an opening entry identifies exactly one asset or
    liability account with `opening_account_id`, has exactly two uncategorized
    postings (the target account and managed opening-equity account), and uses
    the normal debit/credit side for that account type. A workspace/account
    may have only one unreversed opening entry at a time. Reverse it before
    recording a replacement.
11. **Managed counter accounts:** each workspace has one internal income
    account, one internal expense account, and one opening-equity account.
    They are created atomically with the Personal Finance workspace and are
    protected by workspace-scoped uniqueness. Existing workspaces receive
    these accounts through a data-preserving migration. Income and expense
    operations resolve their internal counterpart in the application service;
    internal accounts are omitted from account and account-balance lists.

PostgreSQL `CHECK` constraints can validate row-local conditions such as
nonzero amounts. The minimum posting count and zero-sum rule span multiple
rows, so they cannot be guaranteed by ordinary row `CHECK` constraints.
Framework-independent domain validation rejects invalid operations before
persistence; deferred PostgreSQL constraint triggers also check balance,
same-transaction posting insertion, account archival, category/account
compatibility, opening-balance structure and uniqueness, and exact reversal
lines and effective-date ordering at commit. Account type, subtype, and
currency cannot change after the account has postings; currency is additionally
protected by the posting's composite foreign key.
A single SQLAlchemy transaction boundary owns each operation; API handlers
and domain code do not split transaction ownership.

## Use cases

### Record an expense

Create one entry for the effective date with at least two postings: debit the
workspace's managed expense account and optionally assign an expense category;
credit the funding asset or credit a liability according to the payment
method. The backend resolves the counter account and balances the signed
postings.

### Record income

Create one entry with a credit to the workspace's managed income account,
optionally classified by an income category, and a balancing debit to the
receiving asset or a credit that reduces a receivable. The backend resolves
the counter account and balances the signed postings.

### Transfer between owned accounts

Create one entry with a credit to the source balance-sheet account and a debit
to the destination balance-sheet account for the same amount and currency.
There is no income or expense account posting and no income/expense category:
the movement changes the composition of balances, not net income or spending.
Fees, if later supported, are represented by a separate expense posting in
the same balanced entry.

### Record opening balances

Create or reuse a workspace equity account with subtype `opening_balance`.
Record each opening position in a balanced journal entry dated for the agreed
opening date, with the offset posted to that equity account. For example, an
asset balance is a debit to the asset and a credit to opening equity; an
outstanding liability is a credit to the liability and a debit to opening
equity. These entries are balance-sheet initialization, not income or
expense, and carry no income/expense category. An account may have only one
unreversed opening-balance operation. A retry with the same idempotency key
returns the original operation; a second initialization under a different key
is rejected both by the application and by a deferred PostgreSQL constraint
trigger. Correct an opening amount by reversing the original first, then
record the replacement as a new operation. The entry records which asset or
liability is being initialized. The opening-equity account is module-managed
and cannot be selected for ordinary journal entries.

### Retry a financial operation

The caller supplies a UUID idempotency key for each write. Store a SHA-256
fingerprint of the normalized operation name and arguments with the journal
entry. A retry with the same key and same request returns the committed entry
without adding postings; the same key with changed arguments is rejected.
Keys are workspace-scoped, so the same UUID in another workspace is unrelated.

### Read an account balance or history

Calculate balance by summing postings for the account, optionally bounded by
`effective_date`. Include archived accounts in historical views; exclude them
from new-entry account selection.

### Archive an account or category

Set `archived_at` instead of deleting the record. Existing entries and
postings remain intact. Archived accounts are not eligible for ordinary new
postings, but remain available when generating a reversal of existing history.
Archived categories remain available to interpret historical reports but
should not be offered for new classification.

## Architectural decisions and boundaries

- **Bounded module:** the Personal Finance module owns this schema and its
  application operations. Other modules consume a defined application
  interface rather than querying its tables directly.
- **PostgreSQL system of record:** use native UUID and exact `NUMERIC` values,
  composite foreign keys, restrictive deletion, and reviewed Alembic
  migrations. SQLAlchemy 2 models should map persistence and relationships;
  ledger validation belongs in framework-independent domain/application code
  as well as database constraints where feasible. PostgreSQL deferred triggers
  validate entry/reversal invariants; account type and currency are immutable
  after first posting.
- **EUR-first, currency-aware schema:** `Currency` is an explicit reference
  table, and workspace, account, and posting currency references make the
  initial assumption visible. EUR is the only enabled currency and every
  initial posting is EUR. Do not treat amounts in different currencies as
  directly addable.
- **Multicurrency is a gated extension:** before enabling another currency,
  define how an operation records transaction amounts, workspace-functional
  values, exchange rates, rate timestamps/sources, and FX gains/losses.
  Cross-currency entries must preserve an explicitly defined balancing rule;
  a numeric sum across unlike currencies is meaningless. Currency references
  alone do not claim that FX transactions or valuation are implemented.
- **Dates versus instants:** `effective_date` is the user's accounting
  calendar date. `created_at`, `updated_at`, and `archived_at` are
  timezone-aware instants stored in UTC. Workspace timezone is retained for
  interpreting date-based user actions and reporting; it does not change the
  stored effective date.
- **No cached balances:** balances are derived from immutable postings, which
  avoids drift between a cached total and the ledger. Add read models or
  caches only after measured need and with a reconciliation strategy.
- **Security is not implied by the schema:** data is financially sensitive.
  Authentication, authorization, and workspace scoping are enforced by the
  API boundary; PostgreSQL row-level security, encryption, retention, export,
  and deletion policies remain explicit decisions before real user data is
  handled. `institution` is an optional institution label and should be
  minimized and handled as sensitive financial context. Tests use synthetic
  values only; no personal names, account numbers, credentials, or live
  provider data are included.

## REST API

Financial routes always take an explicit workspace identifier and require an
active membership with the capability needed for that operation. Reads require
`READ_WORKSPACE`; writes require `EDIT_FINANCE`. Authorization is checked on
every request and the application service still enforces ledger invariants.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET`, `POST` | `/api/v1/workspaces/{workspace_id}/accounts` | Paginated user-visible account list / account creation; internal managed accounts are omitted |
| `GET` | `/api/v1/workspaces/{workspace_id}/accounts/{account_id}/balance` | Derived balance, optionally through an effective date |
| `GET`, `POST` | `/api/v1/workspaces/{workspace_id}/categories` | Paginated category list / category creation |
| `GET` | `/api/v1/workspaces/{workspace_id}/budgets?month=YYYY-MM-01` | Monthly category limits with ledger-derived actual spend |
| `PUT`, `DELETE` | `/api/v1/workspaces/{workspace_id}/budgets/{category_id}?month=YYYY-MM-01` | Set or remove one category's monthly limit |
| `GET` | `/api/v1/workspaces/{workspace_id}/entries` | Paginated journal entries with inclusive `date_from` / `date_to` filters |
| `POST` | `/api/v1/workspaces/{workspace_id}/income` | Record income |
| `POST` | `/api/v1/workspaces/{workspace_id}/expenses` | Record expense |
| `POST` | `/api/v1/workspaces/{workspace_id}/transfers` | Transfer between accounts |
| `POST` | `/api/v1/workspaces/{workspace_id}/opening-balances` | Initialize an account balance |
| `POST` | `/api/v1/workspaces/{workspace_id}/reversals` | Reverse a journal entry |
| `GET` | `/api/v1/workspaces/{workspace_id}/summary` | Date-filtered income, expense, and net summary |
| `GET` | `/api/v1/workspaces/{workspace_id}/dashboard` | Ledger-derived net worth, cash flow, categories, composition, and recent entries |

Financial writes require a UUID `Idempotency-Key` header. Repeating the same
key and request returns the committed journal entry; reusing the key with a
different request is a conflict. Monetary request values and all monetary
response values use decimal strings, preserving exact decimal precision. Dates
use ISO calendar-date format. List endpoints support bounded `limit` and
`offset` parameters.
The interface formats those exact decimal strings using the workspace
currency and selected locale (for example, `18.200,00 €` in Spanish and
`€18,200.00` in English), rounds only for display to the currency's minor unit,
and does not convert monetary values through binary floating point.

The dashboard endpoint accepts `months` (1, 3, 6, 12, or 24; default 12) and an
optional inclusive `date_to` for reproducible reports. `months=0` covers all
ledger history through `date_to`, starting at the first day of the earliest
effective month with an entry; with no prior entries it returns the selected
end month. Other date ranges begin on the first day of the selected starting
month and use the workspace's local date by default. Income, expenses, savings,
category totals, and monthly cash flow are aggregated from income/expense
postings; transfer postings and opening-balance entries are excluded. Reversal
postings are included on their effective dates, reducing the corresponding
income or expense. Net-worth history and account composition include opening
balances and derive asset and liability positions from balance-sheet postings.
The response includes the net worth at the period start, the change through
`date_to`, and a percentage only when the starting net worth is positive. All
report amounts are returned as exact decimal strings; the browser renders the
charts and formats the displayed amounts but does not calculate financial
indicators.

Income requests provide the receiving account, amount, and optional income
category; expense requests provide the funding account, amount, and optional
expense category. Neither request accepts an income/expense ledger account:
the backend resolves the managed counter account. Posting responses include
the account type so movement history can clearly label those hidden
counterpart postings. Transfers continue to post only between balance-sheet
accounts and therefore do not change income, expense, or net totals.

The API errors use the common error envelope documented in
[IDENTITY.md](./IDENTITY.md). FastAPI's generated OpenAPI description is served
at `/docs` and `/openapi.json`.

### Monthly budget methodology

Budgets are per active expense category and calendar month. Limits are positive
EUR decimal amounts, validated to the currency's two minor-unit places. Actual
spend is the sum of expense-category postings in the selected month; reversal
and refund postings reduce spend on their effective dates. Uncategorized
expenses are not assigned to a category limit. Remaining amount is `limit -
actual spend`; progress is `actual spend / total limit * 100`, rounded to one
decimal place using `ROUND_HALF_UP` for display, while the bar width is clamped
to 0–100%. No budget amount or actual is stored in the ledger, and changing a
limit never creates or modifies a journal entry.

## Not included in this design

Bank integrations, multi-currency conversion, and production security
controls.
