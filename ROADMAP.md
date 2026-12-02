# FinanceLab roadmap

This is a sequence of review gates, not a feature commitment or delivery
schedule. No phase below is implemented unless marked complete.

## 0. Repository and architecture baseline — complete

- [x] Establish repository guidance and initial architecture documentation.
- [x] Add an empty directory scaffold for the planned application boundaries.
- [x] Review and accept the architectural decisions.

## 1. Product and security foundations — scope defined; operational gate pending

- [x] Define the first product scope as private, single-user personal finance
  for a home-hosted server, with a Spanish-first, mobile-first interface.
- [x] Keep public registration disabled and remove workspace/role management
  from the user-facing experience without destructive identity or ledger
  migrations.
- [ ] Review remote-access security, backup/restore, and sensitive-data
  lifecycle for the chosen home-server deployment.
- Select the first financial capability and define its domain terminology,
  inputs, calculation methodology, precision, rounding, and reproducibility
  requirements.
- Decide whether and how any third-party data or AI provider may receive user
  data.

**Gate:** requirements and privacy/security decisions are reviewable before
real financial data or provider integrations are introduced.

## 2. Minimal runnable skeleton — implemented; Compose runtime verification pending

- [x] Add backend and frontend dependency manifests with pinned/reproducible
  dependency resolution.
- [x] Add minimal FastAPI and Vite application entry points without business
  behavior.
- [x] Add local Docker Compose orchestration for PostgreSQL and development
  services.
- [x] Add settings and health behavior with no secrets committed.
- [x] Establish formatter, lint, type-check, and Pytest commands.

**Gate:** a clean checkout can start the documented development environment
and run its checks on the target toolchain.

The backend and frontend checks pass from a clean dependency install. The
Docker Compose configuration has been structurally checked, but its image
build and startup still need verification on a machine with Docker Compose;
the implementation environment does not have Docker installed.

## 3. First deterministic financial capability — ledger foundation implemented; gate pending

- Implement the EUR-first Personal Finance double-entry ledger in its bounded
  module, including income, expense, transfer, opening balance, reversal, and
  account archival operations.
- Add framework-independent domain entities and validation, SQLAlchemy
  persistence, an Alembic migration, and focused unit and PostgreSQL
  integration tests.
- Document ledger assumptions, invariants, and future multicurrency boundary
  in `docs/PERSONAL_FINANCE.md`.
- Verify PostgreSQL integration tests against the isolated schema fixture and
  review the ledger workflows before considering this gate complete.

**Gate:** results are repeatable from captured inputs and pass reviewed
calculation examples and edge cases.

## 4. User experience and protected data — initial navigation and monthly budgets implemented

- [x] Establish the four primary sections (Inicio, Movimientos, Presupuesto,
  Evolución), responsive layouts, and mobile bottom navigation.
- [x] Keep private sign-in and existing ledger/API operations; retain the
  existing account and movement data and workspace-scoped backend records.
- [x] Implement monthly expense-category limits after defining positive EUR
  amounts to two decimal places and actual spend from posted ledger entries.
- [ ] Prepare installable/offline PWA behavior after its scope is defined.
- Review the existing authentication, authorization, and data isolation for
  the private home-server deployment before using real financial data.
- Add migration, backup/restore, and data lifecycle procedures appropriate to
  the deployment target.

**Gate:** access boundaries and data-handling behavior are tested and reviewed.

## 5. Optional provider and AI integrations — pending

- Add provider-neutral ports and one selected adapter at a time.
- Define timeouts, retries, quotas, provenance, freshness, and failure
  behavior.
- Add AI only for a reviewed use case, with data minimization, consent,
  validated outputs, and clear separation from deterministic calculations.

**Gate:** provider failures cannot silently create authoritative financial
results, and privacy/security review is complete.

## 6. Operational readiness — pending

- Measure resource use on the target 4-vCPU/4-GB environment and tune based on
  evidence.
- Add deployment automation, monitored health, backups, restore drills, and
  incident procedures as required by the hosting decision.
- Review dependency updates, access controls, and security posture before
  production use.

**Gate:** operational and security requirements are satisfied for the chosen
hosting environment.
