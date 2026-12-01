import { lazy, Suspense, useState } from "react";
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
import { AccountsPage } from "../features/personalFinance/AccountsPage.tsx";
import { CategoriesPage } from "../features/personalFinance/CategoriesPage.tsx";
import { ImportsPage } from "../features/personalFinance/ImportsPage.tsx";
import { PersonalFinanceLayout } from "../features/personalFinance/PersonalFinanceLayout.tsx";
import { TransactionsPage } from "../features/personalFinance/TransactionsPage.tsx";
import { I18nProvider } from "../shared/i18n.tsx";
import { useI18n } from "../shared/useI18n.ts";
import { ModulePage } from "../shared/ModulePage.tsx";
import { navigationGroups } from "../shared/navigation.ts";
import { OverviewPage } from "../shared/OverviewPage.tsx";
import { Sidebar } from "../shared/Sidebar.tsx";
import { Topbar } from "../shared/Topbar.tsx";

const DashboardPage = lazy(() =>
  import("../features/personalFinance/DashboardPage.tsx").then(
    ({ DashboardPage: page }) => ({ default: page }),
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

function DashboardRoute() {
  const { t } = useI18n();

  return (
    <Suspense
      fallback={
        <p aria-live="polite" className="dashboard-message">
          {t("loadingDashboard")}
        </p>
      }
    >
      <DashboardPage />
    </Suspense>
  );
}

function ApplicationLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { t } = useI18n();

  return (
    <div className="app-shell">
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onToggleCollapsed={() => setCollapsed((value) => !value)}
      />
      <div className="app-main">
        <Topbar
          mobileOpen={mobileOpen}
          onOpenNavigation={() => setMobileOpen(true)}
        />
        <main className="content">
          <div className="content__inner">
            <Outlet />
            <footer className="content-footer">
              <span>{t("brandTagline").toUpperCase()}</span>
              <span>·</span>
              <span>{t("developmentWorkspace").toUpperCase()}</span>
            </footer>
          </div>
        </main>
      </div>
    </div>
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
        <Route element={<ApplicationLayout />}>
          {navigationGroups
            .flatMap((group) => group.items)
            .filter((item) => item.id !== "personalFinance")
            .map((item) => (
              <Route
                element={
                  item.id === "overview" ? (
                    <OverviewPage />
                  ) : (
                    <ModulePage item={item} module={item.id} />
                  )
                }
                key={item.id}
                path={item.path}
              />
            ))}
          <Route element={<PersonalFinanceLayout />} path="/personal-finance">
            <Route element={<DashboardRoute />} index />
            <Route element={<AccountsPage />} path="accounts" />
            <Route element={<CategoriesPage />} path="categories" />
            <Route element={<TransactionsPage />} path="transactions" />
            <Route element={<ImportsPage />} path="imports" />
          </Route>
          <Route element={<Navigate replace to="/" />} path="*" />
        </Route>
      </Route>
      <Route element={<Navigate replace to="/" />} path="*" />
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
