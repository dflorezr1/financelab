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

## Personal Finance navigation

| Change area | Location |
| --- | --- |
| Dashboard | `src/features/personalFinance/dashboard/` |
| Accounts and account-movement dialog | `src/features/personalFinance/accounts/` |
| Transactions | `src/features/personalFinance/transactions/` |
| Budgets | `src/features/personalFinance/budgets/` |
| Categories | `src/features/personalFinance/categories/` |
| Safe and gold | `src/features/personalFinance/safe/` |
| Bank imports | `src/features/personalFinance/imports/` |
| Personal Finance layout | `src/features/personalFinance/shared/layout/` |
| Shared hooks | `src/features/personalFinance/shared/hooks/` |
| Shared presentation helpers | `src/features/personalFinance/shared/presentation/` |
| Application-wide styles | `src/app/styles/` (ordered by `src/app/styles.css`) |

Feature tests remain in `tests/`; use the matching `<feature>*.test.ts` file.
