import { useMemo } from "react";
import type { EChartsOption } from "echarts";
import type { TranslationKey } from "../../../shared/i18nContext.ts";
import { useI18n } from "../../../shared/useI18n.ts";
import { apiRequest } from "../../auth/apiClient.ts";
import { useAmountVisibility } from "../../../shared/hooks/useAmountVisibility.ts";
import { usePersonalFinanceRefresh } from "../../../shared/hooks/personalFinanceRefresh.ts";
import { useDashboardData } from "../../../shared/hooks/useDashboardData.ts";
import { useDashboardMoney } from "../../../shared/hooks/useDashboardMoney.ts";
import type { DashboardData } from "../../../shared/types/dashboard.ts";
import { evolutionMetricLabels } from "../evolutionConfig.ts";
import { monthLabel, tooltipItems } from "../evolutionHelpers.ts";
import type { EvolutionPoint } from "../evolutionTypes.ts";
import { useEvolutionSelection } from "../evolutionSelection.tsx";

export function useEvolution(activeWorkspaceId: string | null) {
  const { locale, t } = useI18n();
  const { amountsHidden } = useAmountVisibility();
  const { refreshKey } = usePersonalFinanceRefresh();
  const { period, setPeriod, evolutionMetric, setEvolutionMetric } = useEvolutionSelection();
  const { data, error } = useDashboardData(
    activeWorkspaceId, period, refreshKey, t, apiRequest<DashboardData>,
  );
  const money = useDashboardMoney(data, amountsHidden, locale);
  const monthFormatter = useMemo(
    () => (value: string) => monthLabel(value, locale),
    [locale],
  );

  const evolutionPoints = useMemo<EvolutionPoint[]>(() => {
    if (!data) {
      return [];
    }
    if (evolutionMetric === "patrimony") {
      return [
        {
          month: data.date_from,
          amount: data.net_worth_at_period_start,
          isPeriodStart: true,
        },
        ...data.net_worth_history.map((point) => ({
          month: point.month,
          amount: point.net_worth,
        })),
      ];
    }
    return data.monthly_cash_flow.map((point) => ({
      month: point.month,
      amount:
        evolutionMetric === "income"
          ? point.income
          : evolutionMetric === "expenses"
            ? point.expenses
            : point.savings,
    }));
  }, [data, evolutionMetric]);

  const evolutionValue = data
    ? evolutionMetric === "patrimony"
      ? data.net_worth
      : evolutionMetric === "income"
        ? data.income
        : evolutionMetric === "expenses"
          ? data.expenses
          : data.savings
    : "0";
  const evolutionDetails: [TranslationKey, string][] = data
    ? evolutionMetric === "patrimony"
      ? [
          ["assets", money(data.assets)],
          ["liabilities", money(data.liabilities)],
        ]
      : evolutionMetric === "income"
        ? [
            ["periodExpenses", money(data.expenses)],
            ["periodSavings", money(data.savings)],
          ]
        : evolutionMetric === "expenses"
          ? [
              ["periodIncome", money(data.income)],
              ["periodSavings", money(data.savings)],
            ]
          : [
              ["periodIncome", money(data.income)],
              ["periodExpenses", money(data.expenses)],
            ]
    : [];
  const evolutionOption = useMemo<EChartsOption>(() => {
    const points = evolutionPoints;
    const values = points.map((point) => Number(point.amount));
    const metricName = t(evolutionMetricLabels[evolutionMetric]);
    return {
      grid: { top: 30, right: 20, bottom: 22, left: 10, containLabel: true },
      tooltip: {
        trigger: "axis",
        formatter: (params) => {
          const item = tooltipItems(params)[0];
          if (!item) {
            return "";
          }
          const point = points[item.dataIndex];
          if (!point) {
            return "";
          }
          const label = point.isPeriodStart
            ? `${t("periodStart")} ${monthFormatter(point.month)}`
            : monthFormatter(point.month);
          return `${label}<br/>${metricName}: ${money(point.amount)}`;
        },
      },
      xAxis: {
        type: "category",
        data: points.map((point) =>
          point.isPeriodStart
            ? t("periodStart")
            : monthFormatter(point.month),
        ),
      },
      yAxis: {
        type: "value",
        min: Math.min(0, ...values),
        max: Math.max(0, ...values),
        splitNumber: 3,
        axisLabel: {
          formatter: (value: number) => money(String(Math.round(value))),
        },
      },
      series: [
        {
          name: metricName,
          type: "line",
          smooth: true,
          showSymbol: true,
          data: values,
        },
      ],
    };
  }, [evolutionMetric, evolutionPoints, money, monthFormatter, t]);

  const evolutionEndpoints =
    evolutionPoints.length > 1
      ? {
          start: evolutionPoints[0]!,
          end: evolutionPoints[evolutionPoints.length - 1]!,
        }
      : null;
  return {
    data, error, evolutionDetails, evolutionEndpoints, evolutionMetric, amountsHidden,
    evolutionOption, evolutionPoints, evolutionValue, locale, money, period,
    setEvolutionMetric, setPeriod, t,
  };
}

export type EvolutionState = ReturnType<typeof useEvolution>;
