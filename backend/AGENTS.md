# Backend guidance

Follow [repository guidance](../AGENTS.md) and its financial, privacy and API
invariants. Keep HTTP handling in `app/api/v1`, business behavior in its owning
module, and technical setup in `app/core` or `app/db`. Authenticate users with
opaque sessions and derive `user_id` only from the verified session. The
Identity and Personal Finance modules own user identity and user-scoped
resources respectively; do not introduce workspaces or double-entry concepts.

For an API change, inspect its route and only the application, domain,
persistence and test code it calls. Identity starts at
`app/api/v1/identity.py`; personal-finance operations and reporting start at
`app/api/v1/personal_finance.py`. Transactions are one positive-amount
`INCOME`, `EXPENSE`, or `TRANSFER` row. Use composed owner/resource foreign
keys where applicable, and keep the opening-balance date consistent with
transaction history. The [architecture](../ARCHITECTURE.md) records schema
and data-preservation constraints.

Run the narrow matching unit test first; use integration tests for persistence
or migrations. Commands and Docker authorization are in [README.md](../README.md#checks).
