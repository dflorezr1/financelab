# Frontend context guide

`src/app` composes routes and application-wide styling. `src/features` owns
user-facing capabilities; `src/shared` contains reusable UI and localization.
Follow the nearest feature instructions before editing feature code.

Start at the affected page or route, then inspect only the API client,
presentation helper, shared component, and tests it directly uses. Search
large files for the relevant symbol and read a narrow range rather than the
whole file.

Run a focused test with
`node --experimental-strip-types --test tests/<matching-file>.test.ts`.
Use `npm run typecheck` or `npm run lint` when the change affects types or
cross-file imports; `npm test` runs the complete frontend test suite.
