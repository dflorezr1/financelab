# FinanceLab

FinanceLab is a private, single-user personal-finance application for a
home-hosted server. Its Spanish-first React interface is mobile-first; the
Python/FastAPI backend is a modular monolith backed by PostgreSQL.

Implemented: private sign-in, accounts, categories, movements and reversals,
monthly category budgets, and the Home and Evolution dashboards. The four
primary sections are Inicio, Movimientos, Presupuesto and Evolución. Balances
and budget actuals come from the backend. Evolution offers 1, 3, 6, 12 months
and all history. See [architecture and feature index](ARCHITECTURE.md) for
boundaries, shared components, design and historical data.

Installable/offline PWA behavior, provider integrations and production
operational readiness remain future work; see [ROADMAP.md](ROADMAP.md).

## Development setup

Requirements: Docker Engine and Compose v2 for the stack; Python 3.12 and
`uv` for backend host checks; Node 22.15.0 and npm for frontend host checks.
The frontend version is recorded in [frontend/.nvmrc](frontend/.nvmrc) and
the supported range in [frontend/package.json](frontend/package.json).

From the repository root, after configuring the local environment:

```sh
cp .env.example .env
# Configure .env for the intended local environment.
docker compose --env-file .env -f infra/compose.yaml up --build
```

Services bind to loopback: frontend at `http://localhost:5173`, API at
`http://localhost:8000/api/v1/health`, OpenAPI at
`http://localhost:8000/docs`, and PostgreSQL on port 5432 by default.
Vite proxies `/api` to the backend. The API health check covers the HTTP
process, not database readiness; PostgreSQL has its own health check.
Add `-d` for background startup. Stop with:

```sh
docker compose --env-file .env -f infra/compose.yaml down
```

This preserves the PostgreSQL volume. Removing volumes destroys local data and
requires an explicit decision. Compose configuration is in
[infra/compose.yaml](infra/compose.yaml); it is a development setup, not a
production security configuration.

### Migrations and first user

Apply migrations only to the intended database. With the development stack
running:

```sh
docker compose --env-file .env -f infra/compose.yaml exec backend uv run --no-sync alembic upgrade head
docker compose --env-file .env -f infra/compose.yaml exec backend uv run --no-sync python -m app.modules.identity.cli.create_first_user
```

The CLI prompts for the email and password; do not put passwords in commands.
It assigns the first user ownership of active migrated workspaces without an
owner. Public registration is disabled by default.

For host execution, configure `FINANCELAB_DATABASE_URL` for the intended
database, then run `uv run alembic upgrade head` and
`uv run python -m app.modules.identity.cli.create_first_user` from `backend/`.

## Checks

Install frontend dependencies with `npm ci` from `frontend/` when needed.
With dependencies already installed, from `frontend/`:

```sh
npm test && npm run typecheck && npm run lint && npm run build
```

For the VS Code Server Node fallback, set `NODE_DIR` once to the active
server's directory containing `node`; do not hard-code its version identifier.
Check `"$NODE_DIR/node" --version` against `frontend/package.json`. With
existing `frontend/node_modules`, run from `frontend/`:

```sh
export PATH="$NODE_DIR:$PATH"
node --experimental-strip-types --test --test-reporter=tap tests/*.test.ts &&
node node_modules/typescript/bin/tsc -b --pretty &&
node node_modules/eslint/bin/eslint.js . &&
node node_modules/typescript/bin/tsc -b && node node_modules/vite/bin/vite.js build
```

An unsupported Node version is a validation limitation. Alternatively, with
an authorized running Compose stack, from the repository root:

```sh
docker compose --env-file .env -f infra/compose.yaml exec frontend sh -c 'npm test && npm run typecheck && npm run lint && npm run build'
```

Backend host checks from `backend/`, after `uv sync --group dev`:

```sh
uv run pytest
uv run ruff check app tests
uv run pyright
```

From the repository root, `make check-backend` groups these checks;
`make test-integration DOCKER=docker` uses an isolated temporary PostgreSQL
container, applies and checks migrations, and runs tests against it. It does
not use the development database. A dedicated `FINANCELAB_TEST_DATABASE_URL`
can be supplied for manual integration tests. See [Makefile](Makefile).

Do not run Docker or open a browser without authorization. Tests and migration
commands are documented here, not claimed to have passed in every environment.
