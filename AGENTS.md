# FinanceLab — Repository Guidance

FinanceLab is a private, multi-user, mobile-first personal finance application.

## Architecture

- Maintain a modular monolith.
- Backend: Python, FastAPI, SQLAlchemy and PostgreSQL.
- Frontend: React, TypeScript, Vite and CSS Modules.
- Infrastructure: Docker Compose.
- Each user independently owns their financial data.
- The database schema is defined in `database/schema.sql`.
- Keep API contracts consistent between the frontend and backend.

## Development

- Follow the nearest applicable AGENTS.md.
- Inspect only the files relevant to the requested change.
- Prefer simple, maintainable solutions.
- Avoid unnecessary abstractions and dependencies.
- Reuse existing components and functionality.
- Do not modify unrelated files.
- Do not introduce new infrastructure without approval.
- Keep documentation consistent with implementation.

## Financial Rules

- Use Decimal for monetary calculations.
- Preserve currency, precision and rounding.
- Support income, expense and transfer transactions.
- Transfers do not count as income or expenses.
- Allow negative account balances.
- PostgreSQL is the source of truth for financial data.

## Security

- Derive the user identity from the authenticated session.
- Scope all financial operations by user_id.
- Enforce data ownership at application and database levels.
- Never trust client-supplied ownership identifiers.
- Never commit credentials or secrets.
- Preserve authentication and session security.

## Database

- Maintain `database/schema.sql` as the authoritative schema.
- Keep SQLAlchemy models aligned with the database schema.
- Never delete or recreate existing databases without approval.
- Preserve existing financial data.

## Documentation

- ARCHITECTURE.md: technical architecture.
- README.md: installation and execution.
- ROADMAP.md: planned functionality.
