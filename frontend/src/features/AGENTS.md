# Frontend feature context

Pages live in their feature directories and orchestrate the UI. Keep API calls
in `*Api.ts`, pure display transformations in `*Presentation.ts`, and
cross-feature hooks and presentation helpers in `src/shared/hooks/` and
`src/shared/utils/`. Shared code must not import feature code. The backend
remains authoritative for balances and financial calculations.

For a focused change, begin with the page in its feature directory, then follow
only its directly imported API/presentation helpers and matching
`frontend/tests` files. `src/shared/styles/index.css` is the ordered global
stylesheet entry point; feature rules live in component-local CSS Modules.
For a visual change, inspect only the matching styles. Home and
evolution are separate features sharing dashboard data and money formatting.
