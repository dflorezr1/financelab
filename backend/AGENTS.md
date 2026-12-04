# Backend Guidance

Follow the repository guidance in ../AGENTS.md.

## Architecture

- Organize modules by business capability.
- Separate HTTP routing, business logic and database access.
- Keep shared configuration in app/core/.
- Keep database infrastructure in app/db/.
- Avoid unnecessary abstraction layers and circular dependencies.

## Database

- Follow database/schema.sql.
- Keep SQLAlchemy models aligned with the database schema.
- Use explicit database transaction boundaries.
- Preserve existing financial data.
- Enforce same-user relationships through database constraints.

## Financial Rules

- Use Decimal for monetary calculations.
- Support INCOME, EXPENSE and TRANSFER transactions.
- Store transaction amounts as positive values.
- Derive account balances from initial balances and transactions.
- Exclude transfers from income, expenses and budget consumption.
- Keep currency and date handling explicit.

## Authentication

- Authenticate users through verified sessions.
- Derive user_id from the authenticated session.
- Scope all financial operations by user_id.
- Preserve password hashing, session expiration and CSRF protection.
- Never expose credentials or sensitive financial data.

## Development

- Prefer simple and explicit implementations.
- Reuse existing business logic when applicable.
- Keep API schemas consistent with frontend consumers.
- Avoid modifying unrelated modules.
