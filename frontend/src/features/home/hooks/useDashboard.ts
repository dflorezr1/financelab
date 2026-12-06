import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { useI18n } from "../../../shared/useI18n.ts";
import {
  dashboardAccountRows,
  formatExactMoney,
} from "../../../shared/utils/accountPresentation.ts";
import { useAmountVisibility } from "../../../shared/hooks/useAmountVisibility.ts";
import { usePersonalFinanceRefresh } from "../../../shared/hooks/personalFinanceRefresh.ts";

import { loadHomeEvolution } from "../homeApi.ts";
import { presentGoalProgress } from "../goalPresentation.ts";
import { sparklineCoordinates } from "../dashboardHelpers.ts";
import { useHomeData } from "./useHomeData.ts";
import { useDashboardGoal } from "./useDashboardGoal.ts";

export function useDashboard() {
  const navigate = useNavigate();
  const { locale, t } = useI18n();
  const { amountsHidden, toggleAmountsHidden } = useAmountVisibility();
  const { refreshKey, refresh } = usePersonalFinanceRefresh();

  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(
    null,
  );

  const [sparkline, setSparkline] = useState<{
    refreshKey: number;
    coordinates: string | null;
  } | null>(null);

  const { data, error, loading } = useHomeData(refreshKey, t);

  const currency = data?.currency ?? "EUR";
  const minorUnit = 2;

  const goal = data?.goals[0] ?? null;
  const goalForm = useDashboardGoal(goal, refresh, t, locale);

  const goalProgress = goal ? presentGoalProgress(goal, locale) : null;

  const accountRows = useMemo(
    () => dashboardAccountRows(data?.accounts ?? []),
    [data?.accounts],
  );

  const money = useMemo(
    () => (amount: string) =>
      amountsHidden
        ? "••••"
        : formatExactMoney(amount, currency, locale, minorUnit),
    [amountsHidden, currency, locale, minorUnit],
  );

  useEffect(() => {
    const controller = new AbortController();

    void loadHomeEvolution(controller.signal)
      .then((response) => {
        if (controller.signal.aborted) {
          return;
        }

        setSparkline({
          refreshKey,
          coordinates: sparklineCoordinates([
            response.initial_net_worth,
            ...response.points.map((point) => point.net_worth),
          ]),
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setSparkline({
            refreshKey,
            coordinates: null,
          });
        }
      });

    return () => controller.abort();
  }, [refreshKey]);

  const homeSparkline =
    sparkline?.refreshKey === refreshKey ? sparkline.coordinates : null;

  return {
    ...goalForm,
    data,
    loading,
    error,
    accountRows,
    amountsHidden,
    currency,
    minorUnit,
    monthlyBudget: data?.budget ?? null,
    goalProgress,
    homeSparkline,
    locale,
    money,
    navigate,
    selectedAccountId,
    setSelectedAccountId,
    t,
    toggleAmountsHidden,
  };
}

export type DashboardState = ReturnType<typeof useDashboard>;
