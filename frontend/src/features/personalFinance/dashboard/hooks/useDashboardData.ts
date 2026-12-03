import { useEffect, useState } from "react";

import type { useI18n } from "../../../../shared/useI18n.ts";
import { apiRequest } from "../../../auth/apiClient.ts";
import { loadAccountOverview } from "../../accounts/accountsApi.ts";
import { loadMonthlyBudgets } from "../../budgets/budgetsApi.ts";
import { errorMessage } from "../dashboardHelpers.ts";
import type { DashboardData, DashboardLoad } from "../dashboardTypes.ts";

export function useDashboardData(
  activeWorkspaceId: string | null,
  requestPeriod: number,
  isEvolutionPage: boolean,
  refreshKey: number,
  t: ReturnType<typeof useI18n>["t"],
) {
  const [loaded, setLoaded] = useState<DashboardLoad | null>(null);
  const [loadError, setLoadError] = useState<{ key: string; message: string } | null>(
    null,
  );
  const requestKey =
    `${activeWorkspaceId ?? ""}:${requestPeriod}:${refreshKey}:${isEvolutionPage ? "evolution" : "home"}`;
  const data = loaded?.key === requestKey ? loaded.data : null;
  const accountOverview =
    loaded?.key === requestKey ? loaded.accountOverview : null;
  const monthlyBudget =
    loaded?.key === requestKey ? loaded.monthlyBudget : null;
  const error = loadError?.key === requestKey ? loadError.message : null;

  useEffect(() => {
    if (!activeWorkspaceId) {
      return;
    }
    const controller = new AbortController();
    const dashboardRequest = apiRequest<DashboardData>(
      `/workspaces/${activeWorkspaceId}/dashboard?months=${requestPeriod}`,
      { signal: controller.signal },
    );
    const accountOverviewRequest = isEvolutionPage
      ? Promise.resolve(null)
      : loadAccountOverview(activeWorkspaceId, controller.signal);
    void Promise.all([dashboardRequest, accountOverviewRequest])
      .then(async ([response, nextAccountOverview]) => {
        const nextMonthlyBudget = isEvolutionPage
          ? null
          : await loadMonthlyBudgets(
              activeWorkspaceId,
              `${response.date_to.slice(0, 7)}-01`,
              controller.signal,
            );
        if (controller.signal.aborted) {
          return;
        }
        setLoaded({
          key: requestKey,
          data: response,
          accountOverview: nextAccountOverview,
          monthlyBudget: nextMonthlyBudget,
        });
        setLoadError(null);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError({
            key: requestKey,
            message: errorMessage(cause, t("dashboardLoadFailed")),
          });
        }
      });
    return () => controller.abort();
  }, [activeWorkspaceId, isEvolutionPage, requestKey, requestPeriod, t]);

  return { data, accountOverview, monthlyBudget, error };
}
