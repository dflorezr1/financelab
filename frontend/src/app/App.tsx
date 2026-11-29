import { useState } from "react";
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
} from "react-router-dom";

import { I18nProvider } from "../shared/i18n.tsx";
import { useI18n } from "../shared/useI18n.ts";
import { ModulePage } from "../shared/ModulePage.tsx";
import { navigationGroups } from "../shared/navigation.ts";
import { OverviewPage } from "../shared/OverviewPage.tsx";
import { Sidebar } from "../shared/Sidebar.tsx";
import { Topbar } from "../shared/Topbar.tsx";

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
      <Route element={<ApplicationLayout />}>
        {navigationGroups
          .flatMap((group) => group.items)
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
        <Route element={<Navigate replace to="/" />} path="*" />
      </Route>
    </Routes>
  );
}

function App() {
  return (
    <I18nProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </I18nProvider>
  );
}

export default App;
