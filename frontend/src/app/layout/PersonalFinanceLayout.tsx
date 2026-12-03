import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";

import { useI18n } from "../../shared/useI18n.ts";
import { RefreshContext } from "../../shared/hooks/personalFinanceRefresh.ts";
import styles from "./PersonalFinanceLayout.module.css";

export function PersonalFinanceLayout() {
  const [refreshKey, setRefreshKey] = useState(0);
  const { t } = useI18n();
  const { pathname } = useLocation();
  const showManagementLinks = [
    "/personal-finance/accounts",
    "/personal-finance/categories",
  ].some((path) => pathname.startsWith(path));
  const value = {
    refreshKey,
    refresh: () => setRefreshKey((current) => current + 1),
  };

  return (
    <RefreshContext.Provider value={value}>
      {showManagementLinks && (
        <nav aria-label={t("personalFinanceNavigation")} className={styles.navigation}>
          <NavLink to="/personal-finance/accounts">{t("accounts")}</NavLink>
          <NavLink to="/personal-finance/categories">{t("categories")}</NavLink>
        </nav>
      )}
      <Outlet />
    </RefreshContext.Provider>
  );
}
