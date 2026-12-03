# Frontend context guide

`src/app` composes routes and application-wide styling. `src/features` owns
user-facing capabilities; `src/shared` contains reusable UI and localization.
Follow the nearest feature instructions before editing feature code.

Start at the affected page or route, then inspect only the API client,
presentation helper, shared component, and tests it directly uses. Search
large files for the relevant symbol and read a narrow range rather than the
whole file.

## Runtime and validation

Run frontend commands in Docker Compose; do not install host dependencies.
After code changes, rebuild the frontend with:

```sh
sudo docker compose --env-file .env -f infra/compose.yaml up -d --build frontend
```

Validate with:

```sh
sudo docker compose --env-file .env -f infra/compose.yaml exec frontend sh -c 'npm test && npm run typecheck && npm run lint && npm run build'
```

The manually verified baseline is Node 22.15.1, npm 10.9.2, 36/36 frontend
tests passing, typecheck and production build passing, and ESLint with 0 errors
and 4 warnings. The backend unit-test baseline is 34/34 passing. If Docker
requires sudo, have the user run the commands and provide the results.

## Personal Finance navigation

| Change area | Location |
| --- | --- |
| Dashboard composition | `src/features/personalFinance/dashboard/DashboardPage.tsx` |
| Dashboard cards, charts and dialogs | `src/features/personalFinance/dashboard/components/` |
| Dashboard state, loading and goal | `src/features/personalFinance/dashboard/hooks/` |
| Dashboard types and presentation | `src/features/personalFinance/dashboard/dashboardTypes.ts`, `dashboardHelpers.ts`, `dashboardPresentation.ts`, `goalPresentation.ts` |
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
