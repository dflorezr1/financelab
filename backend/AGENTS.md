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

## Historical gold accounts

The retired frontend recorded gold as ordinary `asset`/`other` accounts and
valuation adjustments as income or expense entries. The backend has no
gold-specific classification; these balances and postings remain in general
net-worth, history, and activity calculations.

Removing their effect requires explicit approval and identification of the
affected accounts. Alternatives are: retain the existing accounting; exclude
confirmed accounts in reporting, with a consistent policy for historical
balances and activity; or make reviewed, balanced accounting entries effective
from an agreed date, preserving earlier history. Do not convert to cash or
delete historical records automatically.
