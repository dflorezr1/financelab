# Backend guidance

Follow [repository guidance](../AGENTS.md) and its financial, privacy and API
invariants. Keep HTTP handling in `app/api/v1`, business behavior in its owning
module, and technical setup in `app/core` or `app/db`.

For an API change, inspect its route and only the application, domain,
persistence and test code it calls. Identity starts at `app/api/v1/identity.py`;
ledger and reporting start at `app/api/v1/personal_finance.py`. The
[architecture](../ARCHITECTURE.md#historical-data) records data-preservation
constraints.

Run the narrow matching unit test first; use integration tests for persistence
or migrations. Commands and Docker authorization are in [README.md](../README.md#checks).
