# Personal Finance frontend context

Pages in this folder orchestrate the UI. Keep API calls in `*Api.ts`, pure
display transformations in `*Presentation.ts`, and reusable account/movement
dialogs alongside their feature. The backend remains authoritative for
balances and financial calculations.

For a focused change, begin with the relevant page, then follow only its
directly imported API/presentation helpers and matching `frontend/tests`
files. `src/app/styles.css` is the ordered stylesheet entry point; feature
rules are split into `src/app/styles/`. For a visual change, inspect only the
matching feature stylesheet and preserve the import order.
