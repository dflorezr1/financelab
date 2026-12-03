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

## Feature navigation

| Change area | Location |
| --- | --- |
| Authentication and session | `src/features/auth/` |
| Home composition | `src/features/home/HomePage.tsx` |
| Home cards and dialogs | `src/features/home/components/` |
| Home state, loading and goal | `src/features/home/hooks/` |
| Home presentation | `src/features/home/dashboardHelpers.ts`, `dashboardPresentation.ts`, `goalPresentation.ts` |
| Evolution page, charts and controls | `src/features/evolution/EvolutionPage.tsx`, `src/features/evolution/components/` |
| Evolution state, configuration and presentation | `src/features/evolution/hooks/`, `src/features/evolution/evolutionSelection.tsx`, `EvolutionSelectionProvider.tsx`, `evolutionConfig.ts`, `evolutionHelpers.ts`, `evolutionTypes.ts` |
| Shared dashboard data and formatting | `src/shared/hooks/useDashboardData.ts`, `useDashboardMoney.ts`, `src/shared/utils/dashboardData.ts`, `src/shared/types/dashboard.ts` |
| Accounts and account-movement dialog | `src/features/accounts/` |
| Transactions | `src/features/transactions/` |
| Budgets | `src/features/budget/` |
| Categories | `src/features/categories/` |
| Safe and gold | `src/features/safe/` |
| Routes and mobile layout | `src/app/App.tsx`, `src/app/layout/MobileLayout.tsx` |
| Four-tab navigation | `src/app/layout/BottomNavigation.tsx`, `src/shared/navigation.ts` |
| Cross-feature hooks | `src/shared/hooks/` |
| Cross-feature presentation helpers | `src/shared/utils/` |
| Application-wide styles | `src/app/styles/` (ordered by `src/app/styles.css`) |

Feature tests remain in `tests/`; use the matching `<feature>*.test.ts` file.
Bank CSV import is no longer available in the frontend; existing backend
contracts and previously imported ledger entries remain unchanged.
