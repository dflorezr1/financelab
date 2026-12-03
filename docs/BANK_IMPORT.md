# Historical bank-import data

The CSV bank-import API and processing have been retired. No replacement
bank synchronization is implemented. Existing imports and ledger data are
not deleted or modified by this change.

The historical `pf_bank_import_profiles`, `pf_bank_import_files`,
`pf_bank_import_batches`, `pf_bank_import_confirmations`,
`pf_bank_import_rules`, `pf_bank_import_rows`, `pf_bank_import_matches`, and
`pf_bank_import_entry_links` tables and their SQLAlchemy models remain for
database compatibility. Historical migrations remain unchanged.

Import rows and matches can reference journal entries; entry links associate
an imported row with a journal entry and account. These relationships use
workspace-scoped foreign keys. Batches, rules, and rows also reference accounts
and categories. Removing those records or constraints would require a separate
data-preservation decision.

Previously imported entries remain ordinary ledger entries and participate in
balances and reporting. Historical refunds retain `refund_of_id`; reversal
checks must continue to account for them, including reversed refunds. See
[PERSONAL_FINANCE.md](./PERSONAL_FINANCE.md) for the ledger's invariants.
