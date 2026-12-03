# Backend context guide

Keep HTTP handling in `app/api/v1`, business behavior in its owning module, and
shared technical setup in `app/core` or `app/db`. Follow the nearest module
instructions before changing a business capability.

For an API change, start at its route and follow only the application operation
and persistence/domain code it calls. Avoid loading whole large files; search
for the relevant symbols and inspect narrow ranges.

## Common task paths

- Identity: `app/api/v1/identity.py` → `app/modules/identity/`.
- Ledger/reporting: `app/api/v1/personal_finance.py` →
  `app/modules/personal_finance/`.
- Historical bank-import tables and their ledger relationships remain in
  `app/modules/personal_finance/infrastructure/models.py`; the import API and
  processing are retired. See `../docs/BANK_IMPORT.md` before changing them.
- Unit tests: `tests/unit/test_<capability>.py`; persistence/API behavior:
  `tests/integration/`.

Run the narrow matching test first (`cd backend && uv run pytest
tests/unit/test_<file>.py`). Use `make test-integration` when persistence or
migrations are affected; `make check-backend` runs the full backend checks.
