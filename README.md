# FinanceLab

FinanceLab is planned as a modular platform for investment analysis, personal
finance, and financial intelligence. This repository provides a runnable
development skeleton; financial features have not yet been implemented.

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

The directories reflect the planned boundaries. Only application startup,
configuration, database session/migration setup, and the health check exist;
there is no business behavior or database schema yet.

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
```

The health check and Personal Finance domain unit tests do not require
PostgreSQL. Persistence integration tests require
`FINANCELAB_TEST_DATABASE_URL`; they create and remove a uniquely named
temporary schema in that database and use generated test data only. Frontend
checks remain static/build checks; no REST endpoints or external provider
calls for financial operations exist yet.

## Project documents

- [Architecture and decisions](ARCHITECTURE.md)
- [Development roadmap](ROADMAP.md)
- [Repository instructions for contributors and agents](AGENTS.md)

## Current status

Runnable local development skeleton plus the first Personal Finance ledger
foundation: framework-independent domain rules, PostgreSQL persistence,
migration, and application operations. Financial REST endpoints,
authentication/authorization, frontend workflows, external data integrations,
and AI features are not implemented.
