import { lazy, Suspense, useEffect } from "react";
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

import { CategoriesPage } from "../features/categories/CategoriesPage.tsx";
import { TransactionsPage } from "../features/transactions/TransactionsPage.tsx";
import { BudgetPage } from "../features/budget/BudgetPage.tsx";

import { EvolutionSelectionProvider } from "../features/evolution/EvolutionSelectionProvider.tsx";

import { MobileLayout } from "./layout/MobileLayout.tsx";
import { PersonalFinanceLayout } from "./layout/PersonalFinanceLayout.tsx";

import { I18nProvider } from "../shared/i18n.tsx";
import { useI18n } from "../shared/useI18n.ts";

import authStyles from "../features/auth/LoginPage.module.css";

const HomePage = lazy(() =>
  import("../features/home/HomePage.tsx").then(({ HomePage }) => ({
    default: HomePage,
  })),
);

const EvolutionPage = lazy(() =>
  import("../features/evolution/EvolutionPage.tsx").then(
    ({ EvolutionPage }) => ({ default: EvolutionPage }),
  ),
);

function AuthLoading() {
  const { t } = useI18n();

  return (
    <main aria-live="polite" className={authStyles.page}>
      <div className={authStyles.loading}>
        <span className={authStyles.brand}>
          Finance<span>Lab</span>
        </span>
        <p>{t("loadingSession")}</p>
      </div>
    </main>
  );
}

function RequireAuth() {
  const { status, user } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return <AuthLoading />;
  }

  if (status === "unauthenticated") {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return (
    <EvolutionSelectionProvider key={user?.id}>
      <Outlet />
    </EvolutionSelectionProvider>
  );
}

function AnonymousOnly({ children }: { children: ReactNode }) {
  const { status } = useAuth();

  if (status === "loading") {
    return <AuthLoading />;
  }

  if (status === "authenticated") {
    return <Navigate to="/home" replace />;
  }

  return children;
}

function AppRoutes() {
  return (
    <Suspense fallback={<AuthLoading />}>
      <Routes>
        <Route
          path="/login"
          element={
            <AnonymousOnly>
              <LoginPage />
            </AnonymousOnly>
          }
        />

        <Route element={<RequireAuth />}>
          <Route element={<MobileLayout />}>
            <Route element={<PersonalFinanceLayout />}>
              <Route path="/home" element={<HomePage />} />
              <Route path="/accounts" element={<Navigate to="/home" replace />} />
              <Route path="/categories" element={<CategoriesPage />} />
              <Route path="/transactions" element={<TransactionsPage />} />
              <Route path="/budget" element={<BudgetPage />} />
              <Route path="/evolution" element={<EvolutionPage />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/home" replace />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) {
      return;
    }

    const updateViewport = () => {
      const style = document.documentElement.style;
      if (viewport.scale !== 1) {
        style.removeProperty("--fl-viewport-height");
        style.removeProperty("--fl-viewport-top");
        return;
      }

      style.setProperty("--fl-viewport-height", `${viewport.height}px`);
      style.setProperty("--fl-viewport-top", `${viewport.offsetTop}px`);
    };

    updateViewport();
    viewport.addEventListener("resize", updateViewport);
    viewport.addEventListener("scroll", updateViewport);

    return () => {
      viewport.removeEventListener("resize", updateViewport);
      viewport.removeEventListener("scroll", updateViewport);
      document.documentElement.style.removeProperty("--fl-viewport-height");
      document.documentElement.style.removeProperty("--fl-viewport-top");
    };
  }, []);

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
