# FinanceLab

FinanceLab is a private, multi-user, mobile-first personal finance
application designed for a home server.

Each user independently manages their own accounts, transactions,
budgets, savings goals and financial data.

## Features

- Account management
- Income, expenses and transfers
- Transaction categories
- Monthly budgets
- Savings goals
- Net worth dashboard
- Historical financial evolution
- Open user registration from the sign-in screen

## Requirements

- Docker Engine
- Docker Compose v2

Python and Node.js run inside Docker containers.

## Installation

Clone the repository and configure the environment:

```bash
cp .env.example .env
```

Set the database credentials in `.env`.

Start FinanceLab:

```bash
docker compose --env-file .env -f infra/compose.yaml up -d --build
```

Anyone who can access the application can create a user account from the
sign-in screen. After registering, sign in with the new credentials. Each
account's financial data remains private to that user.

## Services

| Service           | Address                    |
| ----------------- | -------------------------- |
| Frontend          | http://localhost:5173      |
| Backend           | http://localhost:8000      |
| API documentation | http://localhost:8000/docs |
| PostgreSQL        | localhost:5432             |

## Database

The database structure is defined in `database/schema.sql`.

PostgreSQL data is stored in a persistent Docker volume.

To preview replacing unused categories for one user, provide a JSON array
of expense category names on standard input:

```bash
docker compose --env-file .env -f infra/compose.yaml exec -T backend \
  python -m app.features.categories.cli --email YOUR_EMAIL < categories.json
```

Add `--apply` after the email to commit. Categories referenced by transactions
or budgets are retained, and other users' data is not changed.

## Development

View service status:

```bash
docker compose --env-file .env -f infra/compose.yaml ps
```

View application logs:

```bash
docker compose --env-file .env -f infra/compose.yaml logs -f
```

Run frontend tests:

```bash
docker compose --env-file .env -f infra/compose.yaml exec frontend npm test
```

Stop the application:

```bash
docker compose --env-file .env -f infra/compose.yaml down
```

Rebuild the application:

```bash
docker compose --env-file .env -f infra/compose.yaml up -d --build
```

Stopping or rebuilding containers preserves database data.
Do not remove the PostgreSQL volume unless intentional.

## Documentation

- [Architecture](ARCHITECTURE.md)
- [Roadmap](ROADMAP.md)
- [Repository guidance](AGENTS.md)
