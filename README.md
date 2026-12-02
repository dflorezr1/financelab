# FinanceLab

FinanceLab is a private, single-user personal-finance application intended for
a home-hosted server. It includes private authentication and a Personal
Finance ledger exposed through a versioned REST API. The responsive interface
defaults to Spanish and is designed mobile-first for iPhone access.

## Technology direction

- **Backend:** Python 3.12, FastAPI, SQLAlchemy, Alembic
- **Frontend:** React, TypeScript, Vite
- **Database:** PostgreSQL
- **Local orchestration:** Docker Compose
- **Testing:** Pytest
- **Architecture:** modular monolith

## Repository layout

```text
backend/
  alembic/                 # Database migration environment
  app/
    api/                   # HTTP and API versioning
    core/                  # Cross-cutting configuration and primitives
    db/                    # Database setup and shared persistence support
    modules/               # Independently bounded business capabilities
  tests/
    integration/
    unit/
frontend/
  src/
    app/                   # Application composition and routing
    features/              # User-facing feature areas
    shared/                # Reusable UI and client-side utilities
infra/                     # Local and deployment infrastructure
```

The directories reflect the planned boundaries. The application includes the
Personal Finance ledger foundation, Identity, and the versioned `/api/v1` REST
API. The frontend includes private sign-in and Personal Finance account,
category, movement, and import screens. Its four main sections are Inicio,
Movimientos, Presupuesto, and Evolución. Account balances and precision come
from the ledger API; income, expense, transfer, opening-balance, and reversal
operations are submitted to the backend. Monthly budgets are persisted per
expense category; their actuals are derived from posted ledger entries.

## Getting started

### Requirements

- Docker Engine with Docker Compose v2.
- For running checks directly on the host: Python 3.12 with `uv`, and Node.js
  22.15.0 with npm. The Node version is recorded in `.nvmrc`.
- On a remote VS Code environment, forward ports 5173, 8000, and 5432 as
  needed. The Compose services bind to loopback on the server.

### Install and start the development stack

From the repository root:

```bash
cp .env.example .env
# Optionally change the local-only PostgreSQL password in .env.
docker compose --env-file .env -f infra/compose.yaml up --build
```

The first build resolves dependencies and can take a few minutes. The services
are:

- Frontend: <http://localhost:5173>
- Backend API: <http://localhost:8000/api/v1/health>
- OpenAPI documentation: <http://localhost:8000/docs>
- PostgreSQL: `localhost:5432` (available to host tools; application traffic
  uses the private Compose network)

The frontend checks the backend on load and proxies `/api` requests through
Vite. The API health check reports that the HTTP process is responding;
PostgreSQL has an independent container health check. No database connection
is currently required to answer the API health request.

For background startup, add `-d` to the `up --build` command. To follow the
logs later, run:

```bash
docker compose --env-file .env -f infra/compose.yaml logs -f
```

### Stop

From the repository root:

```bash
docker compose --env-file .env -f infra/compose.yaml down
```

This stops and removes the containers but preserves the named PostgreSQL
volume. To also delete that local development database and all its contents,
run `docker compose --env-file .env -f infra/compose.yaml down --volumes`.
Do not use the volume-removal option if you need to keep local data.

### Install dependencies and run checks on the host

Backend:

```bash
cd backend
uv sync --group dev
uv run pytest
uv run ruff check app tests
uv run pyright
```

Frontend:

```bash
cd frontend
npm ci
npm run lint
npm run typecheck
npm run build
npm test
```

The frontend authenticates through the versioned API. Session credentials stay
in the backend-managed `HttpOnly` cookie; the browser client keeps only the
short-lived CSRF value in memory. Existing workspace-scoped records and API
contracts remain intact for compatibility, but workspaces and roles are not
exposed in the user interface. Personal Finance operations use the existing
authorization and backend-calculated balances. Movement filters and pagination are
applied by the API, while the interface displays every ledger posting without
computing balances or net amounts locally. To bootstrap the first account,
follow
[`docs/IDENTITY.md`](./docs/IDENTITY.md).

The versioned API also supports workspace-scoped bank CSV imports. Create a
column-mapping profile, upload a CSV (up to 10 MB and 10,000 rows), review its
paginated preview, resolve matches, then confirm up to 1,000 rows atomically.
Uploads are staged only; they do not post ledger entries before confirmation.
Import profiles, deterministic categorization rules, history, cancellation,
and row reconciliation use the existing workspace capabilities. See
[`docs/BANK_IMPORT.md`](./docs/BANK_IMPORT.md) for the API and reconciliation
rules.

The health check and domain unit tests do not require PostgreSQL. Persistence
integration tests run against a temporary PostgreSQL 16 container. Reproduce
the integration suite and migration checks with `make test-integration`; the
target publishes the test database on an ephemeral loopback port, applies and
checks all migrations, runs the test suite with an unreachable application
database URL, then removes the container. It does not read `.env` or use the
development database. Docker access and the backend dependencies are required.
`FINANCELAB_TEST_DATABASE_URL` can also be set to a dedicated test database
when running the integration suite manually; the API tests reject a URL that
matches the configured application database. Run standard backend checks with
`make check-backend`. Secure cookies are enabled by default; local HTTP
Compose development explicitly opts out with
`FINANCELAB_SECURE_COOKIES=false`.

### Create the first user

```bash
cd backend
export FINANCELAB_DATABASE_URL='postgresql+psycopg://USER:PASSWORD@HOST:5432/DATABASE'
uv run alembic upgrade head
uv run python -m app.modules.identity.cli.create_first_user \
  --email admin@example.com --display-name Administrator
```

The CLI prompts for the password without echoing it; do not pass `--password`
in a shell command. Run it only after pointing `FINANCELAB_DATABASE_URL` at
the intended database and applying migrations. The bootstrap creates the
initial Identity user and assigns that user as owner of active migrated
workspaces that do not yet have an owner. Public registration is disabled by
default and should remain disabled for the intended single-user deployment.

## Project documents

- [Architecture and decisions](ARCHITECTURE.md)
- [Development roadmap](ROADMAP.md)
- [Repository instructions for contributors and agents](AGENTS.md)

## Current status

Runnable local development application with the Personal Finance ledger,
Identity, PostgreSQL persistence and migrations, Argon2id credentials, opaque
sessions, existing authorization, administrative bootstrap, and versioned
REST endpoints, including the staged bank-import API. Public registration is
disabled by default. Frontend private login, account and category management,
transaction listing, ledger operations, reversals, and persisted monthly
category budgets are implemented. Dashboard history supports 1, 3, 6, 12, 24,
and all-history periods. PWA installability/offline behavior is not
implemented. Existing market,
research, risk, quantitative, and AI code is retained but excluded from the
user-facing navigation.
