# Frontend Guidance

Follow the repository guidance in ../AGENTS.md.

## Architecture

- Organize code by feature.
- Separate pages, components, hooks and API clients.
- Place reusable components and utilities in shared/.
- Shared code must not depend on feature code.
- Avoid duplicated logic and unnecessary abstractions.

## Design System

- Use CSS Modules alongside components.
- Use centralized design tokens from shared/styles/tokens.css.
- Reuse existing shared components.
- Avoid hardcoded colors, spacing and typography when tokens exist.
- Preserve mobile-first layouts, safe areas and accessibility.
- Avoid !important and additional CSS frameworks.

## Financial Data

- Use backend-provided financial values.
- Preserve currency formatting and monetary precision.
- Do not duplicate authoritative financial calculations in the frontend.
- Keep API clients and TypeScript types aligned with the backend.

## Authentication

- Clear user-specific state and cached data on logout or identity change.
- Preserve authentication and session security.
- Never expose another user's financial data.

## Development

- Prefer simple, reusable components.
- Keep changes within the requested scope.
- Do not introduce dependencies without approval.
- Do not run Docker or open a browser without authorization.
