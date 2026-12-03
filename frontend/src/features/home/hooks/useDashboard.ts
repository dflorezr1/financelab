import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useI18n } from "../../../shared/useI18n.ts";
import { apiRequest } from "../../auth/apiClient.ts";
import { dashboardAccountRows } from "../../../shared/utils/accountPresentation.ts";
import { sumDecimals } from "../../../shared/utils/accountMovements.ts";
import { isSafeAccount, safeInstitution } from "../../../shared/utils/safePresentation.ts";
import { useAmountVisibility } from "../../../shared/hooks/amountVisibility.tsx";
import { usePersonalFinanceRefresh } from "../../../shared/hooks/personalFinanceRefresh.ts";
import { useDashboardMoney } from "../../../shared/hooks/useDashboardMoney.ts";
import { currentMonthCashFlow } from "../dashboardPresentation.ts";
import { calculateGoalProgress } from "../goalPresentation.ts";
import { sparklineCoordinates } from "../dashboardHelpers.ts";
import { useHomeData } from "./useHomeData.ts";
import { useDashboardGoal } from "./useDashboardGoal.ts";

export function useDashboard(activeWorkspaceId: string | null) {
  const navigate = useNavigate();
  const { locale, t } = useI18n();
  const { amountsHidden, toggleAmountsHidden } = useAmountVisibility();
  const { refresh, refreshKey } = usePersonalFinanceRefresh();
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(
    null,
  );
  const { data, accountOverview, monthlyBudget, error } = useHomeData(
    activeWorkspaceId, refreshKey, t,
  );
  const {
    goalTarget, goalAmount, setGoalAmount, goalDialogOpen, setGoalDialogOpen,
    goalError, goalNotice, openGoalEditor, submitGoal,
  } = useDashboardGoal(activeWorkspaceId, t);
  const accountRows = accountOverview
    ? dashboardAccountRows(
        accountOverview.accounts,
        accountOverview.summary.balances,
      )
    : [];
  const safeRows = accountRows.filter((row) => isSafeAccount(row.account));
  const regularRows = accountRows.filter((row) => !isSafeAccount(row.account));
  const safeBalance = safeRows.reduce(
    (total, row) => sumDecimals([total, row.balance]),
    "0",
  );

  async function createSafe() {
    if (!activeWorkspaceId) {
      return;
    }
    const base = `/workspaces/${activeWorkspaceId}/accounts`;
    try {
      for (const [name, subtype] of [
        [`${safeInstitution} · ${t("cashCounter")}`, "cash"],
        [`${safeInstitution} · ${t("goldCounter")}`, "other"],
      ]) {
        await apiRequest(base, {
          method: "POST",
          body: {
            name,
            account_type: "asset",
            account_subtype: subtype,
            institution: safeInstitution,
          },
        });
      }
    } finally {
      refresh();
    }
  }
  const money = useDashboardMoney(data, amountsHidden, locale);
  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === "es" ? "es-ES" : "en-US", {
        dateStyle: "medium",
        timeZone: "UTC",
      }),
    [locale],
  );
  const currentMonth = data
    ? currentMonthCashFlow(data.monthly_cash_flow, data.date_to)
    : undefined;
  const goalProgress = data
    ? calculateGoalProgress(data.net_worth, goalTarget, locale)
    : null;
  const homeSparkline = data
    ? sparklineCoordinates([
        data.net_worth_at_period_start,
        ...data.net_worth_history.map((point) => point.net_worth),
      ])
    : null;

  return {
    activeWorkspaceId, accountOverview, accountRows, amountsHidden, createSafe,
    currentMonth, data, dateFormatter, error, goalAmount,
    goalDialogOpen, goalError, goalNotice, goalProgress, goalTarget, homeSparkline,
    locale, money, monthlyBudget, navigate, openGoalEditor,
    regularRows, safeBalance, safeRows, selectedAccountId,
    setGoalAmount, setGoalDialogOpen, setSelectedAccountId, submitGoal, t,
    toggleAmountsHidden,
  };
}

export type DashboardState = ReturnType<typeof useDashboard>;
