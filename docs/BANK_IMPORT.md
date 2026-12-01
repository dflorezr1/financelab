# Bank import design

> This design is approved. The first implementation phase adds backend domain,
> persistence, parsing, reconciliation, and confirmation behavior. It does not
> add REST endpoints or frontend screens.

## Goals and boundaries

Allow a workspace member to import a CSV statement, inspect and correct its
normalized transactions, and explicitly confirm the selected transactions
before any ledger posting is created. Support bank-specific CSV adapters and a
generic configurable column-mapping profile.

The capability belongs inside the Personal Finance bounded module. The HTTP
layer handles upload validation and workspace authorization; application
services orchestrate import and confirmation; deterministic parsing,
normalization, duplicate detection, and transfer suggestions are framework
independent; repositories and CSV adapters belong to infrastructure. Do not
add a banking provider dependency or network connection. A profile identifies
the selected adapter and retains the exact mapping and parser versions used
for an import.

The existing ledger remains authoritative. Its rules and current persistence
contract are described in [PERSONAL_FINANCE.md](./PERSONAL_FINANCE.md):
entries are complete and balanced, use `Decimal`, are idempotent per
workspace, and are append-only. Imports must use the existing ledger domain
operations; they must not insert postings directly or rewrite existing
history.

## Architecture

```text
Browser
  -> versioned Personal Finance API
     -> workspace authorization (Identity capability interface)
     -> BankImport application service
        -> CSV adapter registry
           -> bank-specific adapter OR generic column-mapping adapter
        -> deterministic normalization and reconciliation
        -> import repositories + Personal Finance ledger domain
           -> one Unit of Work / PostgreSQL transaction at confirmation
```

Parsing and preview creation are separate from ledger confirmation. The
adapter converts source rows into a provider-neutral representation and keeps
the original values. A normalizer produces a canonical candidate. Rules can
suggest categories, duplicate and transfer checks can raise review flags, and
the user can edit or exclude candidates in the preview. None of these steps
creates journal entries or postings.

Bank adapters should implement a small contract: identify their supported CSV
shape when selected, parse headers and rows into neutral raw transactions,
and report row-level parse errors without discarding the source values. Adapter
selection is explicit; header detection may suggest a profile but must not
silently pick one or infer financial meaning. The generic adapter uses a saved
column mapping and parsing settings, not bank-specific code.

## Proposed data model

All records are workspace-scoped. Workspace references and relationships use
composite foreign keys where applicable, following the ledger's existing
isolation pattern. These are logical entities; final SQL types and constraints
must be reviewed when implementation is planned.

| Entity | Important fields and purpose |
| --- | --- |
| `BankImportProfile` | `id`, `workspace_id`, display name, adapter key and version, column mapping, date format, encoding, delimiter, decimal/group separators, amount-sign convention, optional currency mapping, and enabled state. The exact settings used are snapshotted into each batch so later profile edits cannot change prior imports. |
| `BankImportFile` | `id`, `workspace_id`, original filename (treated as untrusted display text), original CSV bytes in a bounded PostgreSQL `BYTEA`, content SHA-256, byte length, and received timestamp. Keeping the source with the staged rows avoids adding a storage service and permits audit back to the exact file; access is workspace-authorized and file contents are never written to logs. |
| `BankImportBatch` | `id`, `workspace_id`, target account, file and optional profile references, status (`preview`, `partially_confirmed`, `confirmed`, `cancelled`, `expired`), parser/mapping/rule versions, request idempotency key and fingerprint, and lifecycle timestamps including `expires_at` (30 days after creation). |
| `BankImportRow` | `id`, `workspace_id`, batch and source row number, original cell values, normalized date/description/amount/currency/external transaction ID, canonical fingerprint, parse and review state, chosen operation kind, category and categorization provenance, duplicate/transfer/refund review references, and reviewer/timestamp. Invalid rows remain inspectable and cannot be confirmed. |
| `BankImportRule` | `id`, `workspace_id`, priority, enabled state, deterministic predicates, target category, optional operation suggestion, and version/timestamps. Rules are workspace-owned and cannot post transactions. |
| `BankImportEntryLink` | Workspace-scoped link from an imported row to a ledger entry and target account, with link kind (`created`, `reconciled_existing`, or `transfer_counterpart`). Two statement rows for opposite sides of one transfer can link to the same entry using distinct accounts. A uniqueness constraint prevents linking the same row or ledger account movement twice. |
| `BankImportMatch` | Persisted review record connecting candidate rows, a candidate row to any existing ledger entry (including manually created entries), or a refund row to its original expense. It records match kind, evidence, status, and resolution; a suggestion is not itself a confirmed accounting relationship. |

Store the original file and each original row separately from normalized
values. Do not rely on a filename or content hash as the only provenance.
`BankImportEntryLink` is created only in the same transaction as the ledger
entry and confirmed row state. Existing journal entries need no rewrite:
their import link is absent, and their immutable postings remain untouched.

The approved limits are 10 MB (10,000,000 bytes) per CSV file, 10,000 data rows per file, and
1,000 source rows per confirmation request (including rows pulled in as
transfer counterparts). Pending batches expire after 30 days and cannot be
confirmed after expiry. EUR is the initial and only operational currency.
Database encryption at rest and retention/deletion policy for expired files
remain operational requirements before accepting real user statements.
Deleting a file must not delete a committed ledger entry or its row-to-entry
provenance; the design should retain a minimal audit record and content hash
according to the approved retention policy.

## CSV profiles and normalization

A profile maps required source fields and optional fields:

- Required: transaction date, description, and either a signed amount column
  or a debit/credit pair.
- Optional: stable bank transaction ID, currency, transaction type/code,
  counterparty/reference, and running balance. A running balance is useful for
  reconciliation, but never overrides the transaction amount.
- Settings: UTF encoding (including BOM handling), delimiter, quote rules,
  explicit date format, decimal and grouping separators, debit/credit
  interpretation, and the mapping from bank signs to ledger signs.

Normalization rules:

1. Preserve raw cell values and source row number before transforming anything.
   Reject malformed quoting, duplicate/ambiguous headers, missing required
   mappings, unsupported encodings, and rows with the wrong number of fields
   as row-level errors where safe to continue.
2. Parse dates only with the selected profile's explicit formats. Do not guess
   between ambiguous values such as `03/04/2026`. Store a calendar `date`, not
   a timezone-adjusted instant.
3. Normalize descriptions with Unicode NFKC, trim leading/trailing whitespace,
   and collapse internal whitespace for matching. Preserve the bank's original
   description unchanged for display and traceability. Do not remove references
   or digits from the displayed value.
4. Parse amounts directly as finite `Decimal`; never pass through binary
   floating point. Require exactly one valid amount source: signed amount, or
   a valid debit/credit pair. Reject rows with both debit and credit populated,
   invalid grouping, zero amounts, non-finite values, or precision beyond the
   ledger's supported eight decimal places. Do not silently round. Currency
   minor-unit rounding is not inferred during import.
5. Normalize the bank's amount convention into a signed ledger posting amount
   for the target account: debit-positive and credit-negative. For an asset,
   an increase is positive and a decrease negative; for a liability, reducing
   the liability is positive and increasing it is negative. The profile must
   state the required sign conversion; if it is missing or ambiguous, require
   user correction rather than infer it. The current ledger only accepts
   currencies enabled for the workspace and account; phase one accepts EUR
   only and rejects or flags any other currency rather than converting it.
6. Normalize a stable external transaction ID by trimming and preserving its
   case unless the adapter contract guarantees case-insensitivity. Do not
   synthesize an external ID from mutable description text.

The normalized row should retain the profile/parser version and the mapping
snapshot so a reviewer can explain how every candidate was derived.

## Duplicate detection and transfer suggestions

Duplicate detection is layered and conservative:

1. **Definite source duplicate:** same workspace, target account, adapter
   namespace, and stable external transaction ID. Enforce uniqueness for this
   key when the bank guarantees the ID is stable. Mark the row duplicate and
   link it to the earlier import/ledger record; do not post it automatically.
2. **Exact file/row replay:** same file content hash, target account, profile
   mapping snapshot, and source row identity. Return the prior batch for a
   matching upload idempotency key. A repeat with a new key should warn and
   offer the prior import rather than silently making a second batch.
3. **Heuristic candidate:** compare target account, effective date, absolute
   amount, currency, and normalized description or reference against staged
   rows and ledger entries. Since two legitimate purchases may share these
   fields, this is a review warning only. Never suppress a candidate or discard
   a ledger transaction solely because a heuristic score is high.
4. **Already-imported source row:** a committed `BankImportEntryLink` is
   definitive and makes the row ineligible for another posting.

The current ledger does not store a bank's external transaction ID on ordinary
manual entries. Search existing, non-reversed ledger movements by workspace,
target account, exact signed amount, and a three-calendar-day date window;
description/reference similarity may rank candidates but is not conclusive.
This search includes manually created movements. The user can explicitly
reconcile an imported row to the selected existing entry. Confirmation then
creates only the provenance link and row state, not another journal entry.
Unselected candidate matches remain warnings. A duplicate decision retains
its evidence and resolution; a rejected duplicate stays in the import record,
not the ledger.

Transfer detection is also a suggestion, never an automatic classification.
Compare rows from different active accounts in the same workspace and
currency, across all unexpired batches. Strong candidates have equal absolute
normalized amounts, opposite ledger signs, and dates no more than three
calendar days apart; reference and description similarity may raise
confidence but are not mandatory evidence. Match rows one-to-one and show the
matched account, date, amount, and originating batch in the preview.
Different amounts, currencies, same-account pairs, or ambiguous many-to-many
matches require manual resolution. Fees are separate expense movements, not a
reason to force an unequal pair into a transfer.

To confirm a paired transfer, the user accepts both rows as one transfer. If
the second statement row has not arrived, the user may select the counter
account and create one transfer entry; a later imported counterpart is
reconciled to that existing entry and does not create another movement. A pair
from two staged batches can also be confirmed as one ledger operation, linking
both source rows atomically. The operation's effective date is the later of
the two statement dates; both original dates remain in provenance. A
transfer already recorded manually is likewise linked, not reposted.
Unresolved transfer suggestions remain unposted.

## Refunds and returns

A refund is not a full reversal. The user explicitly classifies the imported
row as a refund and links it to an existing, unreversed expense entry in the
same workspace. The imported amount must be positive as a bank-account
increase after normalization, and the total of this and prior refunds must not
exceed the original expense amount. The refund is a new, balanced journal
entry dated on the refund's statement date: credit the original expense
account for the refund amount (negative signed expense posting), retain the
original expense category, and debit the selected receiving asset/liability
account (positive signed posting). The new entry references the original with
`refund_of_id`; the original expense and any prior refund entries are never
edited.

Partial refunds may be recorded more than once up to the unrefunded balance.
The application serializes refund confirmation on the workspace and original
entry, recalculates the refundable remainder in the confirmation transaction,
and rejects excess or concurrent over-refunds. A full refund is represented
by the same linked refund entry when it offsets the full remaining amount; it
is not recorded as `reversal_of_id`. If the expense was already reversed, the
refund is rejected. A refund without a confidently selected original expense
remains unposted for manual resolution. If the bank corrects or voids a
previously imported refund, use the normal reversal workflow for that refund
entry and preserve both source rows.

## Categorization and preview

Rules are deterministic, inspectable, and workspace-local. A rule may use
exact/prefix/contains matching on normalized description or counterparty,
bank transaction code, and explicit amount/date conditions. Avoid arbitrary
code, network lookups, and unbounded regular expressions. Run enabled rules by
stable priority and ID order against a versioned snapshot:

- One unambiguous match proposes a category and records the rule ID/version.
- No match leaves the category unassigned.
- Conflicting matches are shown for manual selection; do not silently take a
  category based on incidental iteration order.
- A user selection overrides a rule suggestion and records manual provenance.
- Categories must belong to the same workspace, be active, and match the
  income/expense operation kind. Transfers do not receive an income/expense
  category.

The preview displays original and normalized date, description and amount;
target account; proposed income/expense/transfer kind; category and whether it
came from a rule or user; validation issues; duplicate and transfer warnings;
and the exact source filename and row number. Users can edit valid fields,
resolve warnings, and exclude rows. Invalid rows and unresolved duplicates or
transfer candidates cannot be included in confirmation.

## Confirmation and ledger invariants

The upload and preview endpoints may persist import metadata and staged rows,
but **must not create `JournalEntry` or `Posting` rows**. The confirm action is
the only import workflow that posts financial movements.

Confirmation uses a single application-owned Unit of Work for the selected
rows. It locks the batch and eligible rows, revalidates workspace, account,
currency, category, reviewed operation, unresolved flags, and idempotency,
then builds ledger entries through the existing Personal Finance domain
operations:

- Income: `record_income` with the selected receiving account/category.
- Expense: `record_expense` with the selected funding account/category.
- Transfer: `transfer` with two distinct balance-sheet accounts and no
  income/expense category.
- Refund: a new refund operation linked to an unreversed expense entry; it
  reduces that expense and preserves its category.
- Reconciliation-only match: link the row to a selected existing entry and
  account-side posting without creating any journal entry or posting.

Do not call existing public service methods if that would open a separate
transaction per row. Expose an application operation that reuses the same
domain constructors and repositories while owning one transaction for ledger
entries, postings, import row states, and provenance links. If any selected row
fails validation or persistence, roll back the entire confirmation request;
the preview remains available for correction. Unselected rows remain staged
and may be confirmed later. A batch is `partially_confirmed` until all
eligible rows are either posted, reconciled, or explicitly excluded. At most
1,000 source rows may be confirmed in one transaction.

The domain and database must continue to enforce the existing ledger rules:

- each committed entry has at least two nonzero postings;
- signed amounts balance exactly to zero per currency;
- account, category, currency, entry, and workspace references are valid and
  scoped to the same workspace;
- category kind matches the income/expense posting;
- archived or internal accounts cannot be selected as ordinary targets;
- entries and postings are inserted atomically and are append-only.

An import correction after posting is a normal compensating/reversal
operation. Never edit or delete the original journal entry or posting. Keep
the import source link intact and add a correction/reversal link where
appropriate.

## Idempotency, authorization, and isolation

- Every upload and confirmation has a client-supplied idempotency key scoped
  to the authorized workspace. Store a canonical request fingerprint. A retry
  with the same key and payload returns the prior result; the same key with a
  different payload is a conflict.
- Additionally persist a stable per-row ledger idempotency key (or a stable
  transfer-group key for paired rows). Enforce one committed ledger link per
  source row and per ledger-entry/account side. This protects against retry
  after a response loss, parallel confirmation, or duplicate submissions
  across later statement batches.
- The confirmation fingerprint covers the batch, sorted selected row IDs,
  and their final reviewed operation/account/category choices. Lock the batch
  before validating and posting; database uniqueness remains the final
  concurrency guard.
- Resolve the active user and workspace capability at the API boundary for
  every read and write. Every repository query includes `workspace_id`; never
  authorize from an upload-supplied account or workspace ID alone.
- Composite foreign keys prevent cross-workspace references but do not replace
  authorization. Return no file contents or row data from another workspace.
- Avoid logging CSV contents, full descriptions, account numbers, or
  transaction references. Use synthetic data in tests.

Versioned API operations:

| Operation | Purpose |
| --- | --- |
| `GET/POST /api/v1/workspaces/{workspace_id}/bank-import-profiles` | List and configure workspace-specific adapter/mapping profiles. |
| `POST /api/v1/workspaces/{workspace_id}/bank-imports` | Upload one multipart CSV and create a staged preview; requires an idempotency key. |
| `GET /api/v1/workspaces/{workspace_id}/bank-imports` | Return paginated workspace import history. |
| `GET /api/v1/workspaces/{workspace_id}/bank-imports/{batch_id}` | Retrieve a paginated preview and row-level validation/reconciliation state. |
| `PATCH /api/v1/workspaces/{workspace_id}/bank-imports/{batch_id}/rows/{row_id}` | Save a user's reviewed operation, account, category, transfer pair, or exclusion. |
| `PATCH /api/v1/workspaces/{workspace_id}/bank-imports/{batch_id}/rows/{row_id}/correction` | Correct an invalid row's normalized date, description, or amount. |
| `POST /api/v1/workspaces/{workspace_id}/bank-imports/{batch_id}/confirm` | Confirm selected eligible rows atomically; requires an idempotency key. |
| `POST /api/v1/workspaces/{workspace_id}/bank-imports/{batch_id}/cancel` | Cancel an unconfirmed batch without creating ledger entries. |
| `GET/POST /api/v1/workspaces/{workspace_id}/bank-import-rules` | List and create deterministic categorization rules. |
| `PATCH /api/v1/workspaces/{workspace_id}/bank-import-rules/{rule_id}` | Update an existing categorization rule. |

Read operations require the workspace read capability. Profile, rule,
upload, review, confirm, and cancel operations require the appropriate finance
edit capability. The exact capability names and error envelope should follow
the existing API contract; no new authorization bypass is introduced.

Uploads accept `account_id`, `profile_id`, and `file` as multipart form fields.
The API reads no more than 10 MB plus one byte before rejecting an oversized
upload. Preview and history accept `limit` (1-500) and `offset` query
parameters. Import amounts are returned as decimal strings to preserve their
exact scale. The API does not include uploaded file contents in responses or
logs.

## Reconciliation rules

Before confirmation, the preview must show:

- source row count, valid/invalid count, eligible count, excluded count, and
  duplicate/transfer warnings;
- a parsed amount total by currency and target account, clearly labeled as a
  preview subtotal rather than an account balance;
- when the file contains a running balance, whether the statement's arithmetic
  reconciles under the selected sign convention (opening balance plus bank
  balance movements equals closing balance). Derive bank-balance movements
  from normalized ledger amounts: they have the same sign for assets and the
  opposite sign for liabilities. A mismatch is a warning or blocking issue
  according to the profile's completeness; it must never be silently corrected
  by changing row amounts;
- the difference between the statement closing balance and the ledger account
  balance only when both values cover the same effective date and scope. This
  is advisory and does not create an opening balance or adjustment.

Rows outside the statement's date range, repeated headers, pending/voided bank
rows, and summary/footer lines must be explicitly classified by an adapter or
shown as ignored-with-reason. They must not be mistaken for transactions.
Unknown transaction codes remain visible and require user review. No balancing
entry, opening balance, FX conversion, or fee is synthesized to make a CSV
total reconcile.

## Test cases

Use deterministic CSV fixtures and synthetic accounts/workspaces. Unit tests
must not use a network service. Persistence and authorization behavior should
be covered against PostgreSQL as well as fast domain tests.

| Area | Case and expected result |
| --- | --- |
| Adapter | Supported bank header and delimiter produce the expected neutral rows; unsupported format reports a clear profile/format error. |
| Generic profile | Reordered columns and explicit mapping parse correctly; a missing required mapping blocks preview. |
| CSV validation | UTF-8 BOM, quoted delimiters/newlines, duplicate headers, malformed quoting, wrong field count, and unsupported encoding have deterministic outcomes. |
| Limits and expiry | A file above 10 MB (10,000,000 bytes) or 10,000 data rows is rejected; a pending batch expires after 30 days; confirmation above 1,000 source rows is rejected. |
| Dates | Explicit ISO and configured locale formats parse; ambiguous or invalid dates are row errors, not guessed dates. |
| Amounts | Signed and debit/credit profiles produce exact `Decimal` values; locale separators, negative values, zero, malformed grouping, NaN/infinity, conflicting debit/credit, and more than eight decimal places are covered. |
| Description | Unicode normalization and whitespace produce stable match text while raw source text remains unchanged. |
| Staging boundary | Upload, preview, rule evaluation, edits, exclusions, and cancellation create no journal entries or postings. |
| Duplicates | Stable external-ID duplicates are definite; heuristic matches are warnings; two legitimate same-day equal-value purchases are not silently dropped; exact upload retry returns the prior batch. |
| Transfers | Equal opposite-signed amounts on distinct same-currency accounts across batches and within three days suggest a pair; confirmation creates one entry. A counterpart arriving after an existing transfer links to it without another posting. Unequal amount, same account, wrong currency, and ambiguous many-to-many cases require review. |
| Existing entries | A row matching a manually entered expense/income/transfer can be explicitly reconciled to its account-side posting; confirmation adds provenance only and does not change ledger balances. |
| Refunds | Partial/full refunds link to the original unreversed expense, preserve its category, reduce expense by exact `Decimal`, cannot exceed the remaining refundable amount, and leave the original entry immutable. |
| Categorization | One deterministic rule proposes a matching category; conflicting rules require review; manual choice wins; archived, cross-workspace, or wrong-kind category is rejected. |
| Ledger operation | Confirmed income/expense uses the correct selected account, managed counter-account and category; confirmed transfer creates no income/expense postings; opening-balance and unrelated history are unchanged. |
| Atomicity | Force a failure in one selected row and verify that no selected row's journal entry, postings, state change, or provenance link commits. |
| Idempotency | Same upload/confirm key and payload returns the original result; changed payload conflicts; concurrent confirmation yields one committed ledger entry per source row and one linked ledger side. |
| Traceability | Each posted row resolves to exact file hash, source row/raw values, normalized candidate, review decision, and journal entry; paired transfer rows link to the same entry. |
| Workspace isolation | A user cannot preview, edit, confirm, cancel, or inspect a file/batch/row/account from another workspace, including by guessed UUID. |
| Expiration | A pending batch can be confirmed before its 30-day expiry; after expiry it cannot post, but its audit metadata remains intact. |
| Historical safety | Import confirmation and reversal preserve all pre-existing entries and postings; a correction adds a reversal rather than mutating the original. |
| Privacy | Errors and logs do not include file contents, credentials, full account numbers, or full transaction payloads. |

## Decisions required before implementation

- Database encryption, retention, and expired-file deletion policy.
- Initial bank adapters and their versioned sign/date/transaction-code
  conventions. EUR is the only supported operational currency in phase one.
- Final endpoint names, response schemas, and whether profiles/rules can be
  shared across workspaces. This design defaults to workspace ownership.

CSV is the only file format in scope. OFX, QIF, PDF/OCR, live bank connections,
automatic financial decisions, and autonomous ledger posting are not included.
