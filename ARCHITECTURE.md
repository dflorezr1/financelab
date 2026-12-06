# FinanceLab Architecture

## 1. Overview

FinanceLab is a private, multi-user, mobile-first personal finance
application hosted on a home server.

Each user independently manages their own financial data.

The application prioritizes simplicity, maintainability, privacy
and accurate financial calculations.

## 2. Technology Stack

### Backend

- Python 3.12
- FastAPI
- SQLAlchemy
- PostgreSQL
- Pydantic
- Argon2
- Uvicorn

### Frontend

- React
- TypeScript
- Vite
- React Router
- CSS Modules
- ECharts

### Infrastructure

- Docker Compose
- Ubuntu Server 24.04 LTS

## 3. System Architecture

Frontend → Backend API → PostgreSQL

The frontend and backend are independent components communicating
through an HTTP JSON API.

The backend is organized as a modular monolith, with each module
responsible for a specific business capability.

API changes must be coordinated with their frontend consumers.

## 4. Backend Architecture

Organize backend code by business capability:

- Authentication
- Users
- Accounts
- Transactions
- Categories
- Budgets
- Savings goals
- Dashboard
- Evolution

Separate HTTP routing, business logic and database access.

Keep business rules independent of HTTP requests and external services.

SQLAlchemy manages database access and transaction boundaries.

Avoid unnecessary abstraction layers and duplicated business logic.

## 5. Frontend Architecture

Organize the React application by feature.

Each feature owns its pages, components, hooks and API clients.

Reusable components, styles, types and utilities belong in shared/.

Use CSS Modules for component styles and centralized design tokens
for colors, spacing, typography and dimensions.

The interface is optimized for mobile devices.

## 6. Database

PostgreSQL is the authoritative source of financial data.

The complete database structure is defined in database/schema.sql.

Database tables:

- users
- sessions
- accounts
- categories
- transactions
- budgets
- savings_goals

Keep the SQLAlchemy models aligned with the SQL schema.

Preserve existing data when changing the database structure.

## 7. Financial Model

Supported transaction types:

- INCOME
- EXPENSE
- TRANSFER

Account balances are calculated from initial balances and transactions.

Movement edits preserve their accounts and type. Deleting a transfer removes
the single shared transaction from both account histories.

Movement search matches descriptions, category names and account names within
the authenticated user's data. Search and date ordering are applied before
pagination, with stable tie-breakers for movements on the same day.
The movements view selects a calendar month and loads all matching pages.
Search spans all months while retaining any explicit date and other filters;
clearing it restores the selected month.

New accounts are ordinary accounts; legacy liability accounts remain available
with their existing balances and movements. Negative balances are allowed.

Transfers between accounts are not considered income or expenses.

When a user confirms permanent account deletion, its exclusive transactions
are deleted. Transfers become income or expenses on the remaining account.
These changes and the account deletion are committed in one database transaction.

An empty budget month can copy the authenticated user's limits from the
preceding month. Copying is atomic and does not overwrite existing limits.

Use decimal arithmetic for financial calculations.

Store monetary values using NUMERIC(24,8).

Keep currency and date information explicit.

## 8. Authentication and Security

Financial data belongs directly to authenticated users.

All financial queries and operations must be scoped by user_id.

Derive the user identity from the authenticated session.

Enforce ownership through application logic and database constraints.

Passwords must be hashed with Argon2.

Protect session credentials, financial information and application secrets.

## 9. Deployment

Docker Compose manages three services:

- postgres
- backend
- frontend

PostgreSQL data is stored in a persistent Docker volume.

Application configuration is provided through environment variables.

The .env.example file documents required configuration variables.

## 10. Design Principles

- Simplicity before unnecessary complexity.
- High cohesion and low coupling.
- Clear module responsibilities.
- Reusable components.
- Accurate financial calculations.
- User data isolation.
- Minimal external dependencies.
