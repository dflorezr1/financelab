import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";

import { useI18n } from "../../shared/useI18n.ts";
import { RefreshContext } from "./personalFinanceRefresh.ts";

export function PersonalFinanceLayout() {
  const [refreshKey, setRefreshKey] = useState(0);
  const { t } = useI18n();
  const value = {
    refreshKey,
    refresh: () => setRefreshKey((current) => current + 1),
  };

  return (
    <RefreshContext.Provider value={value}>
      <nav aria-label={t("personalFinanceNavigation")} className="finance-nav">
        <NavLink end to="/personal-finance">
          {t("dashboard")}
        </NavLink>
        <NavLink to="/personal-finance/accounts">{t("accounts")}</NavLink>
        <NavLink to="/personal-finance/categories">{t("categories")}</NavLink>
        <NavLink to="/personal-finance/transactions">
          {t("transactions")}
        </NavLink>
        <NavLink to="/personal-finance/imports">{t("imports")}</NavLink>
      </nav>
      <Outlet />
    </RefreshContext.Provider>
  );
}
