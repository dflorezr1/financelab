# FinanceLab architecture

## Goals and constraints

FinanceLab is a **modular monolith** for one user's personal finances, hosted
on a private home server and accessed through a responsive, mobile-first web
interface. The initial server target is Ubuntu Server 24.04 LTS with 4 vCPUs
and 4 GB RAM, developed remotely using VS Code. The baseline runtime is Python
3.12. The interface defaults to Spanish and is prepared for later PWA work;
offline behavior and installability are not implemented.

The architecture prioritizes maintainability, provider independence,
reproducible financial results, privacy, and a hard boundary between financial
rules and AI. The resource budget favors a small number of processes and
services. It does not justify splitting the application into microservices or
adding infrastructure such as a message broker before a demonstrated need.

## System shape

```text
Browser
  |
  | HTTPS / versioned JSON API
  v
FastAPI application (one deployable modular monolith)
  |-- API and application orchestration
  |-- Bounded business modules
  |-- Deterministic financial domain logic
  |-- Provider adapters (future integrations, when approved)
  |
  +----------------------> PostgreSQL
  |
  +----------------------> Future external providers, only through adapters
```

The React application is a separate build artifact and communicates with the
backend through its HTTP API. The API contract is the integration boundary;
frontend code must not depend on backend internals.

## Decisions

The following are the initial architectural baseline and should be revisited
through explicit review when requirements or operating constraints change.

### D1. Modular monolith

Keep the backend in one deployable application, organized by business
capability. A module owns its domain rules and persistence-facing operations.
Modules may depend on explicitly exposed application interfaces, not on another
module's private implementation or tables. Extract a service only when
independent scaling, deployment, or ownership needs are evidenced.

Known exception: Personal Finance's workspace repository accesses Identity's
workspace model directly when provisioning workspaces. Replacing this
cross-module infrastructure dependency requires a reviewed boundary and
isolated PostgreSQL integration tests; it has not been changed.

The implemented capabilities are Identity and the EUR-first Personal Finance
double-entry ledger. Their routes and access rules start in
[identity.py](backend/app/api/v1/identity.py) and
[personal_finance.py](backend/app/api/v1/personal_finance.py). Identity and Personal Finance
persist data in workspace-scoped records. The frontend no longer exposes
workspace or role management; existing records, access checks, and API
contracts remain unchanged in this phase to preserve authentication and
financial data.

### D2. Layered backend, framework-independent domain

Separate HTTP/API handling, application orchestration, domain rules, and
infrastructure adapters. FastAPI belongs at the API boundary; SQLAlchemy and
provider SDKs belong in infrastructure. Domain calculations should be
callable without a web request, database, or network.

Backend database access uses SQLAlchemy sessions, with transaction boundaries
controlled by application operations.
Avoid mixing transaction ownership between API handlers and domain code.

### D3. Financial values and reproducibility

- Represent monetary and precision-sensitive values with decimal arithmetic,
  never binary floating point.
- Carry currency explicitly; do not assume one global currency.
- Define precision, rounding mode, and rounding point as part of each
  calculation's documented methodology. Do not round implicitly at arbitrary
  layer boundaries.
- Use explicit timezone-aware instants for events and explicit calendar dates
  for date-based financial periods. Document the relevant timezone/calendar
  convention where it affects a result.
- Keep core calculations deterministic and free of I/O. Record or make
  available the input data, assumptions, methodology/version, and relevant
  source-data timestamp needed to reproduce and explain a result.
- Use stable ordering and explicit missing-data behavior where inputs could
  otherwise produce different results.

Storage formats, asset classes and calculation methodologies beyond the
implemented ledger remain to be specified with their respective features.

### D4. Provider independence

External market-data, banking, AI, and other providers are accessed through
provider-neutral interfaces and replaceable adapters. Provider-specific
schemas, SDK types, credentials, and error formats must not leak into domain
modules or the public API. Normalize data at the adapter boundary and retain
source/provenance information where it is needed to interpret results.

No specific provider is selected in this baseline. Provider selection,
licensing, rate limits, data retention, and fallback policy require review
before an integration is implemented.

### D5. AI is separate and advisory

AI orchestration is a distinct capability and may use provider adapters, but
does not own financial calculations or authoritative balances. Financial
results come from deterministic domain services; AI may help explain or
summarize those results and must distinguish generated content from verified
data.

AI interfaces should be structured, validated, and versioned as needed. Keep
model/provider details out of core domain types. Minimize prompt data, avoid
sending sensitive data to third parties by default, and require explicit
product/privacy review and appropriate user consent before such sharing. Do
not permit model output to trigger trades, transfers, or other financial
transactions autonomously.

### D6. API and frontend boundary

Expose a versioned HTTP API (initially `/api/v1`) and keep transport concerns
out of business modules. Treat request validation and authorization through
Identity's public interfaces as boundary responsibilities; enforce business
invariants again in the application/domain layer. Use the backend's OpenAPI
description as the contract source of truth when client generation or
contract checks are introduced.

Organize the React/TypeScript client by feature, with shared UI and API
utilities separated from feature code. Do not duplicate financial calculation
rules in the browser as an authority.

### D7. PostgreSQL and migrations

PostgreSQL is the system of record. Schema changes are made with reviewed,
versioned Alembic migrations; do not rely on automatic production schema
creation. Keep module ownership clear in schema and repository code.

Data retention, deletion/export semantics, encryption and backup policy, and
production access controls need explicit operational/product decisions before
handling real user data.

### D8. Security and privacy

- Do not commit credentials, private keys, or real user/financial data.
- Load secrets from the deployment environment or a secret-management
  mechanism; keep safe examples separate from actual secrets.
- Minimize sensitive data in logs, errors, analytics, prompts, and test
  fixtures. Never log credentials or full financial payloads by default.
- Validate inputs at system boundaries and use least-privilege database and
  provider credentials.
- Identity's implementation is in [identity](backend/app/modules/identity/);
  opaque sessions, CSRF checks, role/capability authorization, and
  workspace-scoped isolation remain implemented at the application boundary.
  Public registration remains disabled by default. These underlying
  compatibility mechanisms are not exposed as user-facing workspace or role
  management.
  Threat-model review, shared rate limiting across workers, database row-level
  security, and production TLS/deployment controls remain required before
  production use.

### D9. Resource-conscious deployment and validation

Use Docker Compose for local orchestration of the application and PostgreSQL.
Keep the initial topology small and
avoid optional infrastructure that consumes memory or operational effort
without a requirement. Establish resource limits and a measured production
configuration rather than assuming local Compose settings are production
capacity guarantees.

Use Pytest for backend tests. Keep domain tests fast and deterministic; use
PostgreSQL-backed integration tests for persistence behavior. External
provider tests should use controlled fakes or recorded fixtures and must not
require live credentials in the default test suite.

The initial local Compose topology contains only PostgreSQL, the FastAPI
backend, and the Vite development server. Services are published on host
loopback, and Vite proxies API requests over the private Compose network. The
API health endpoint reports HTTP-process availability only; PostgreSQL has an
independent Compose health check. This endpoint is not a database readiness
claim. The frontend declares a Spanish-language web app manifest and matching
theme colors as PWA groundwork; installability and offline behavior are not
implemented.

## Frontend structure and feature index

The mobile shell in [MobileLayout.tsx](frontend/src/app/layout/MobileLayout.tsx)
provides branding, language and session controls, safe-area spacing and the
four-tab [navigation](frontend/src/shared/navigation.ts).
[App.tsx](frontend/src/app/App.tsx) defines guarded routes; Home and Evolution
are lazy loaded. Accounts and categories are management routes. Feature pages
orchestrate their local components and hooks; API clients live in the owning
feature. Shared code must not import feature code.

| Capability | Main entry points | Responsibility |
| --- | --- | --- |
| Authentication | [LoginPage.tsx](frontend/src/features/auth/LoginPage.tsx), [AuthProvider.tsx](frontend/src/features/auth/AuthProvider.tsx), [apiClient.ts](frontend/src/features/auth/apiClient.ts) | Sign-in, session and CSRF handling, API requests. |
| Home | [HomePage.tsx](frontend/src/features/home/HomePage.tsx), [components/](frontend/src/features/home/components/), [hooks/](frontend/src/features/home/hooks/) | Net worth, goal, budget, accounts and recent movements; the goal preference is stored locally. |
| Movements | [TransactionsPage.tsx](frontend/src/features/transactions/TransactionsPage.tsx), [transactionsApi.ts](frontend/src/features/transactions/transactionsApi.ts) | Entry form, filters, pagination, postings and reversals. |
| Accounts | [AccountsPage.tsx](frontend/src/features/accounts/AccountsPage.tsx), [accountsApi.ts](frontend/src/features/accounts/accountsApi.ts) | Accounts, balances, forms and account movements. |
| Categories | [CategoriesPage.tsx](frontend/src/features/categories/CategoriesPage.tsx), [categoriesApi.ts](frontend/src/features/categories/categoriesApi.ts) | Category creation and grouped lists. |
| Budget | [BudgetPage.tsx](frontend/src/features/budget/BudgetPage.tsx), [budgetsApi.ts](frontend/src/features/budget/budgetsApi.ts) | Monthly category limits, backend actuals and editing. |
| Evolution | [EvolutionPage.tsx](frontend/src/features/evolution/EvolutionPage.tsx), [evolutionConfig.ts](frontend/src/features/evolution/evolutionConfig.ts) | Historical metrics, periods and ECharts presentation. |
| Shared dashboard data | [useDashboardData.ts](frontend/src/shared/hooks/useDashboardData.ts), [dashboardData.ts](frontend/src/shared/utils/dashboardData.ts) | Shared loading and display data used by Home and Evolution. |

### Shared UI and design

[shared/components/](frontend/src/shared/components/) contains `Button` and
`Card` surfaces/actions, `Dialog` and loading states, `MoneyAmount` and
`MoneySummary` for localized amounts and privacy, `ProgressBar` for accessible
progress, and `BankLogo` for account branding.
[Icons.tsx](frontend/src/shared/Icons.tsx),
[LanguageSwitcher.tsx](frontend/src/shared/LanguageSwitcher.tsx),
[EmptyState.tsx](frontend/src/shared/EmptyState.tsx) and
[PageHeader.tsx](frontend/src/shared/PageHeader.tsx) provide shared controls
and presentation.

The visual reference is [mobile-v5.webp](design/references/mobile-v5.webp).
[index.css](frontend/src/shared/styles/index.css) loads design tokens, reset
and global defaults from [shared/styles/](frontend/src/shared/styles/).
Component and page styling uses adjacent CSS Modules. Preserve actual
responsive layouts, safe areas, accessible focus and reduced motion; use
semantic tokens and verify contrast for the actual color pairings.

## Historical data

Previously imported entries and their metadata remain in the ledger and
[persistence models](backend/app/modules/personal_finance/infrastructure/models.py);
the former import workflow is not part of the current UI or API. Do not remove
those records as a cleanup.

Former safe accounts are ordinary accounts. Historical gold was recorded as
`asset`/`other` accounts and valuation adjustments as income or expense; they
continue to affect backend net worth, history and activity. Any change requires
identifying affected accounts and explicit approval: retain them, define a
consistent reporting exclusion, or make reviewed balanced entries effective
from an agreed date. Do not automatically delete records or convert them to
cash.

## Backend boundaries

```text
backend/app/
  api/       HTTP routing, request/response schemas, API versioning
  core/      Cross-cutting settings and shared technical primitives
  db/        Engine/session setup and shared persistence support
  modules/   Business capabilities, each with its own internal layers
```

Business modules contain their own domain, application, and infrastructure
code. Personal Finance establishes the first concrete module boundary;
additional modules and their internal package layouts remain requirement-led.
Shared code should be small and stable; do not create a generic framework for
hypothetical future modules.

## Open decisions before production features

- User journeys beyond the initial Personal Finance ledger and their
  corresponding domain ownership.
- Market-data and financial-account providers, permitted use, provenance,
  freshness, and outage/fallback behavior.
- Supported currencies, asset classes, calculation standards, rounding, and
  time/calendar conventions by feature.
- AI use cases, providers, consent flow, retention, and data-processing terms.
- Data lifecycle, export/deletion, backup, encryption, and observability
  requirements.
- Production hosting, deployment pipeline, secrets management, and capacity
  targets.
- Remote access and TLS policy for the home server, backup/restore procedures,
  and whether future PWA support requires offline access or push notifications.

Resolve these as requirements arise; do not imply a provider, policy, or
production security property that has not been selected and implemented.
