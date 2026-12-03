import { apiRequest } from "../../auth/apiClient.ts";
import { loadAccountOverview } from "../../accounts/accountsApi.ts";
import { loadMonthlyBudgets } from "../../budget/budgetsApi.ts";
import { useDashboardData } from "../../../shared/hooks/useDashboardData.ts";
import type { DashboardData } from "../../../shared/types/dashboard.ts";
import type { useI18n } from "../../../shared/useI18n.ts";

async function loadHomeExtra(
  workspaceId: string,
  dashboard: Promise<DashboardData>,
  signal: AbortSignal,
) {
  const [response, accountOverview] = await Promise.all([
    dashboard,
    loadAccountOverview(workspaceId, signal),
  ]);
  const monthlyBudget = await loadMonthlyBudgets(
    workspaceId,
    `${response.date_to.slice(0, 7)}-01`,
    signal,
  );
  return { accountOverview, monthlyBudget };
}

export function useHomeData(
  activeWorkspaceId: string | null,
  refreshKey: number,
  t: ReturnType<typeof useI18n>["t"],
) {
  const { data, extra, error } = useDashboardData(
    activeWorkspaceId, 12, refreshKey, t, apiRequest<DashboardData>, loadHomeExtra,
  );
  return {
    data,
    accountOverview: extra?.accountOverview ?? null,
    monthlyBudget: extra?.monthlyBudget ?? null,
    error,
  };
}
