import { useState } from "react";
import { Outlet } from "react-router-dom";

import { RefreshContext } from "../../shared/hooks/personalFinanceRefresh.ts";

export function PersonalFinanceLayout() {
  const [refreshKey, setRefreshKey] = useState(0);
  const value = {
    refreshKey,
    refresh: () => setRefreshKey((current) => current + 1),
  };

  return (
    <RefreshContext.Provider value={value}>
      <Outlet />
    </RefreshContext.Provider>
  );
}
