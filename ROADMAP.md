# FinanceLab roadmap

This is a sequence of review gates, not a feature commitment or delivery
schedule. Individual items and phase headings distinguish implemented work
from pending gates.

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
- [x] Select the Personal Finance ledger as the first financial capability.
- Decide whether and how any third-party data or AI provider may receive user
  data.

**Gate:** requirements and privacy/security decisions are reviewable before
real financial data or provider integrations are introduced.

## 2. Minimal runnable skeleton — implemented; clean-checkout gate pending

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

An earlier implementation environment reported a structural Compose check
without an image build or startup. Current clean-checkout runtime verification
must be established separately; this document does not assert a test result.

## 3. First deterministic financial capability — ledger foundation implemented; gate pending

- [x] Implement the EUR-first Personal Finance double-entry ledger in its bounded
  module, including income, expense, transfer, opening balance, reversal, and
  account archival operations.
- [x] Add framework-independent domain entities and validation, SQLAlchemy
  persistence, an Alembic migration, and focused unit and PostgreSQL
  integration tests.
- [ ] Review and document feature-specific ledger assumptions, invariants and
  the future multicurrency boundary alongside the existing domain code.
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
- [x] Consolidate the mobile-first screen styles into CSS Modules and the
  shared design-system entry point.
- [ ] Prepare installable/offline PWA behavior after its scope is defined.
- Review the existing authentication, authorization, and data isolation for
  the private home-server deployment before using real financial data.
- Add migration, backup/restore, and data lifecycle procedures appropriate to
  the deployment target.

**Gate:** access boundaries and data-handling behavior are tested and reviewed.

### Refactoring validation status

- Backend unit tests, Ruff, Pyright and offline Alembic history/SQL checks
  passed. PostgreSQL integration, migration drift and lockfile validation remain
  pending.
- Frontend tests, typecheck, lint and build passed with unsupported Node 24;
  repeat with the declared Node 22 version. Mobile visual and interactive
  checks, including keyboard and safe-area behavior, remain pending.
- Resolve the documented cross-module workspace persistence dependency only
  after architectural review and isolated integration testing.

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
