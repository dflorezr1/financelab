# Repository guidance

## Project intent

FinanceLab is a private, single-user personal-finance application for a
home-hosted server, with a mobile-first interface. Preserve the modular
monolith and clear module boundaries; do not introduce microservices or
provider-specific assumptions without an explicit decision. Existing
workspace-scoped ledger and identity records are retained for compatibility,
but workspaces and roles are not part of the user-facing product.

## Engineering rules

- Keep financial domain rules independent of FastAPI, SQLAlchemy, the frontend,
  and external providers.
- Use `Decimal` rather than binary floating point for monetary and
  calculation-sensitive values. Make currency, precision, rounding, dates, and
  assumptions explicit.
- Make calculations reproducible: capture the inputs and methodology/version
  needed to explain and repeat a result. Do not delegate authoritative
  calculations to an AI model.
- Isolate external systems behind adapters and provider-neutral interfaces.
  Never make network calls from domain logic.
- Treat user financial data as sensitive. Minimize collection and logging, do
  not commit secrets, and do not send user data to AI or other third parties
  without an explicitly reviewed product decision and appropriate consent.
- Keep AI advisory and separate from deterministic financial logic. Do not
  enable autonomous financial transactions.
- Add or change behavior only within the relevant module. Avoid cross-module
  database or internal implementation access; use defined application
  interfaces.
- Add focused tests for behavior changed. Keep calculation tests deterministic
  and independent of network services.
- Update the relevant documentation when an architectural decision or setup
  instruction changes.

## Working in this repository

- Follow the architecture and current status described in `ARCHITECTURE.md` and
  `README.md`. Proposals in `ROADMAP.md` are not implemented functionality.
- Read the nearest `AGENTS.md` first. For focused work, trace only the relevant
  feature, its direct dependencies, and its tests. Read `ARCHITECTURE.md` for
  boundary changes and `README.md` for setup or runtime behavior.
- Several feature files are large. Locate symbols first and read only the
  relevant ranges instead of loading an entire file into context.
- Do not install dependencies or introduce new infrastructure without an
  explicit task requiring it.
- Before a change is complete, run the smallest applicable formatter, linter,
  type-check, or test command available. Report commands that cannot yet run
  because project manifests or tooling have not been added.
- Keep changes surgical; do not silently broaden scope or alter unrelated work.
