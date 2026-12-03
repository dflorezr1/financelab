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
When Docker is unavailable or explicitly excluded, an existing VS Code Server
Node executable can run the already-installed frontend tools directly. Set
`NODE_DIR` to the active VS Code Server's `server` directory (without relying
on a version-specific path), then from `frontend/` run:

```sh
PATH="$NODE_DIR:$PATH" node --experimental-strip-types --test --test-reporter=tap tests/*.test.ts
PATH="$NODE_DIR:$PATH" node node_modules/typescript/bin/tsc -b --pretty
PATH="$NODE_DIR:$PATH" node node_modules/eslint/bin/eslint.js .
PATH="$NODE_DIR:$PATH" node node_modules/typescript/bin/tsc -b && PATH="$NODE_DIR:$PATH" node node_modules/vite/bin/vite.js build
```

Check `node --version` against `package.json`; a different version is a
validation limitation, not a replacement for the supported runtime.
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

## Design system

The official visual reference is `../design/references/mobile-v5.webp`, with
the agreed functional changes: retain language and session controls and the
existing routes; do not restore the safe, physical gold, desktop functionality,
bank imports, or introduce a central add button.

`src/shared/styles/index.css` composes `tokens.css`, `reset.css` and
`global.css`. The app shell imports only `tokens.css`; the entry point, reset
and base rules remain inactive for unmigrated screens. The new variables use
the `--fl-` prefix. Reset and base rules apply only inside an explicit
`.fl-design-system` root; opting a subtree in requires a deliberate migration
and a check against legacy selectors. Legacy screen styles in
`src/app/styles.css` remain in place.

- Use the semantic tokens as the shared source of visual values. Add reusable
  tokens there instead of duplicating values across features. The font and
  spacing scales are in rem; layouts are mobile-first, with 16px side margins
  and a standard 12px gap between cards, and must not depend on specific phone
  dimensions. Existing page-specific spacing is not migrated yet.
- Put reusable component styles in a CSS Module next to the TSX component;
  use page-local CSS Modules for layout. Keep shared components in `src/shared`
  and feature-specific components in their feature. Do not introduce global
  selectors for component or screen styling.
- Home uses `HomePage.module.css` for its scrollable layout and component-local
  CSS Modules for its wealth, goal, budget, accounts and recent-movement UI.
  Keep the goal dialog's legacy rules and dashboard rules still used by other
  screens until those consumers are migrated.
- Transactions uses `TransactionsPage.module.css` for its scrollable layout
  and component-local CSS Modules for the form, filters, list and pagination.
  The form and recent list coexist; retain the existing reversal and filtering
  behavior and leave shared legacy rules in place for other screens.
- Accounts uses `AccountsPage.module.css` for its scrollable layout and
  component-local CSS Modules for summaries, management, forms and account
  movements. The movements dialog is also consumed by Home; preserve its
  visibility, filtering and icon-management behavior when changing it.
- Budget uses `BudgetPage.module.css` for the sole page scroll container and
  component-local CSS Modules for the month, balance, progress, categories and
  editing dialog. Preserve backend-supplied amounts, progress and visibility.
- Categories uses `CategoriesPage.module.css` for the sole page scroll
  container and component-local CSS Modules for its form and grouped list.
  Preserve creation permissions, validation and existing actions.
- Authentication uses `LoginPage.module.css` for the login and session-loading
  screens, with one scrollable viewport for short screens and virtual keyboards.
  Preserve the existing fields, session notices, language selector and flow.
- Evolution uses `EvolutionPage.module.css` for page scrolling and local CSS
  Modules for controls, chart and summaries. ECharts resolves its metric colors
  from design tokens; preserve its lazy loading, tooltips and data semantics.
- Use system fonts, visible keyboard focus, and at least 44px touch targets
  (including both dimensions for icon-only buttons). Label controls and do not
  communicate meaning by color alone. Verify contrast for each actual
  foreground/background pairing: secondary text and income/expense colors are
  intended for the white surface, not assumed to pass on every background.
  Use the stronger secondary-text token on the app background.
  Use dark text on light selection and button colors; progress and goal colors
  are not assumed suitable for text or standalone control boundaries.
- Use `font-variant-numeric: var(--fl-font-variant-numeric)` for amounts.
  Apply `--fl-safe-area-*` insets where content or fixed navigation touches
  viewport edges; add them to the navigation height rather than covering
  content. The viewport already enables `viewport-fit=cover`.
- Respect reduced motion via the transition tokens. Avoid `!important`,
  `body:has()` screen overrides, external fonts and additional CSS frameworks.

`MoneyAmount`, `MoneySummary`, `ProgressBar`, `Dialog`, `LoadingMessage`/
`LoadingPanel`, `BankLogo`, `EmptyState` and `PageHeader` have shared CSS
Modules. `MoneyAmount` keeps exact formatting and hidden values and renders a
span with tabular numerals. `Card` provides the shared surface and `Button`
provides typed primary/secondary actions; use composition for feature-specific
content and behavior.

The existing page classes passed to progress bars, dialogs and loading
indicators, and the `accounts-summary`, `bank-logo` and `page-header` hooks,
remain for screen-specific legacy rules. Migrate those rules with their
screens; do not remove them while they still have consumers. `FormField`,
movement lists/rows and account rows are not unified yet: their existing
consumers have different semantics, interactions and feature-specific markup.
`BottomNavigation` and `MobileLayout` use app-shell CSS Modules, not shared
components. The temporary `content__inner` class preserves existing screen
scroll rules until those screens migrate.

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
| Accounts composition | `src/features/accounts/AccountsPage.tsx` |
| Account forms, lists, balances and movement dialog | `src/features/accounts/components/` |
| Account loading, form and movement state | `src/features/accounts/hooks/` |
| Account API, types, presentation and bank brands | `src/features/accounts/accountsApi.ts`, `accountsTypes.ts`, `accountsPresentation.ts`, `bankBrands.tsx` |
| Transactions composition | `src/features/transactions/TransactionsPage.tsx` |
| Transaction form, filters and list | `src/features/transactions/components/` |
| Transaction loading, filters and form state | `src/features/transactions/hooks/` |
| Transaction API, types and presentation | `src/features/transactions/transactionsApi.ts`, `transactionsTypes.ts`, `transactionsPresentation.ts`, `transactionsHelpers.ts` |
| Budget composition, state and UI | `src/features/budget/BudgetPage.tsx`, `hooks/`, `components/` |
| Budget API and presentation | `src/features/budget/budgetsApi.ts`, `budgetHelpers.ts`, `src/shared/utils/budgetPresentation.ts` |
| Categories composition, state and UI | `src/features/categories/CategoriesPage.tsx`, `hooks/`, `components/` |
| Categories API and types | `src/features/categories/categoriesApi.ts`, `categoriesTypes.ts` |
| Shared visual components | `src/shared/components/`: money text and summaries, progress, dialogs, loading and bank logos |
| Routes and mobile layout | `src/app/App.tsx`, `src/app/layout/MobileLayout.tsx` |
| Four-tab navigation | `src/app/layout/BottomNavigation.tsx`, `src/shared/navigation.ts` |
| Cross-feature hooks | `src/shared/hooks/` |
| Cross-feature presentation helpers | `src/shared/utils/` |
| Application-wide styles | `src/app/styles/` (ordered by `src/app/styles.css`) |

Feature tests remain in `tests/`; use the matching `<feature>*.test.ts` file.
Bank CSV import is no longer available in the frontend; existing backend
contracts and previously imported ledger entries remain unchanged.

Former safe accounts are displayed separately as ordinary accounts. Historical
gold was recorded as an `asset`/`other` account, and valuation adjustments as
income or expense entries; its balance still contributes to backend net worth
and history. Any future exclusion or retirement requires an explicit,
data-preserving accounting decision and corresponding backend reporting changes.
