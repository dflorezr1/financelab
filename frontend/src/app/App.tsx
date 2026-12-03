import { lazy, Suspense } from "react";
import type { ReactNode } from "react";
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";

import { AuthProvider } from "../features/auth/AuthProvider.tsx";
import { LoginPage } from "../features/auth/LoginPage.tsx";
import { useAuth } from "../features/auth/useAuth.ts";
import { AccountsPage } from "../features/accounts/AccountsPage.tsx";
import { CategoriesPage } from "../features/categories/CategoriesPage.tsx";
import { BudgetPage } from "../features/budget/BudgetPage.tsx";
import { SafePage } from "../features/safe/SafePage.tsx";
import { PersonalFinanceLayout } from "./layout/PersonalFinanceLayout.tsx";
import { TransactionsPage } from "../features/transactions/TransactionsPage.tsx";
import { I18nProvider } from "../shared/i18n.tsx";
import { useI18n } from "../shared/useI18n.ts";
import { MobileLayout } from "./layout/MobileLayout.tsx";
import { EvolutionSelectionProvider } from "../features/evolution/EvolutionSelectionProvider.tsx";

const HomePage = lazy(() =>
  import("../features/home/HomePage.tsx").then(
    ({ HomePage: page }) => ({ default: page }),
  ),
);
const EvolutionPage = lazy(() =>
  import("../features/evolution/EvolutionPage.tsx").then(
    ({ EvolutionPage: page }) => ({ default: page }),
  ),
);

function AuthLoading() {
  const { t } = useI18n();

  return (
    <main aria-live="polite" className="auth-loading">
      <span className="brand__mark" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </span>
      <p>{t("loadingSession")}</p>
    </main>
  );
}

function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return <AuthLoading />;
  }
  if (status === "unauthenticated") {
    return <Navigate replace state={{ from: location }} to="/login" />;
  }
  return <Outlet />;
}

function AnonymousOnly({ children }: { children: ReactNode }) {
  const { status } = useAuth();

  if (status === "loading") {
    return <AuthLoading />;
  }
  if (status === "authenticated") {
    return <Navigate replace to="/" />;
  }
  return children;
}

function DashboardRoute({ children }: { children: ReactNode }) {
  const { t } = useI18n();

  return (
    <Suspense
      fallback={
        <p aria-live="polite" className="dashboard-message">
          {t("loadingDashboard")}
        </p>
      }
    >
      {children}
    </Suspense>
  );
}

function DashboardRouteScope() {
  const { activeWorkspaceId } = useAuth();

  return (
    <EvolutionSelectionProvider key={activeWorkspaceId ?? "no-workspace"}>
      <Outlet />
    </EvolutionSelectionProvider>
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route
        element={
          <AnonymousOnly>
            <LoginPage />
          </AnonymousOnly>
        }
        path="/login"
      />
      <Route element={<RequireAuth />}>
        <Route element={<MobileLayout />}>
          <Route element={<PersonalFinanceLayout />}>
            <Route element={<BudgetPage />} path="/budget" />
          </Route>
          <Route
            element={<Navigate replace to="/personal-finance" />}
            path="/"
          />
          <Route element={<PersonalFinanceLayout />} path="/personal-finance">
            <Route element={<DashboardRouteScope />}>
              <Route element={<DashboardRoute><HomePage /></DashboardRoute>} index />
              <Route element={<DashboardRoute><EvolutionPage /></DashboardRoute>} path="evolution" />
            </Route>
            <Route element={<AccountsPage />} path="accounts" />
            <Route element={<SafePage />} path="safe" />
            <Route element={<CategoriesPage />} path="categories" />
            <Route element={<TransactionsPage />} path="transactions" />
          </Route>
          <Route element={<Navigate replace to="/personal-finance" />} path="*" />
        </Route>
      </Route>
      <Route element={<Navigate replace to="/personal-finance" />} path="*" />
    </Routes>
  );
}

function App() {
  return (
    <I18nProvider>
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
    </I18nProvider>
  );
}

export default App;
