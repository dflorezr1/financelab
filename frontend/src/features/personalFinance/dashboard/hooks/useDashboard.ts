import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { EChartsOption } from "echarts";
import type { TranslationKey } from "../../../../shared/i18nContext.ts";
import { useI18n } from "../../../../shared/useI18n.ts";
import { apiRequest } from "../../../auth/apiClient.ts";
import { dashboardAccountRows, formatExactMoney } from "../../shared/presentation/accountPresentation.ts";
import { sumDecimals } from "../../shared/presentation/accountMovements.ts";
import { isSafeAccount, safeInstitution } from "../../shared/presentation/safePresentation.ts";
import { useAmountVisibility } from "../../shared/hooks/amountVisibility.tsx";
import { usePersonalFinanceRefresh } from "../../shared/hooks/personalFinanceRefresh.ts";
import { currentMonthCashFlow } from "../dashboardPresentation.ts";
import { calculateGoalProgress } from "../goalPresentation.ts";
import { evolutionMetricLabels } from "../dashboardConfig.ts";
import { monthLabel, sparklineCoordinates, tooltipItems } from "../dashboardHelpers.ts";
import type { DashboardPeriod, EvolutionMetric, EvolutionPoint } from "../dashboardTypes.ts";
import { useDashboardData } from "./useDashboardData.ts";
import { useDashboardGoal } from "./useDashboardGoal.ts";

export function useDashboard(activeWorkspaceId: string | null, pathname: string) {
  const navigate = useNavigate();
  const { locale, t } = useI18n();
  const { amountsHidden, toggleAmountsHidden } = useAmountVisibility();
  const { refresh, refreshKey } = usePersonalFinanceRefresh();
  const isEvolutionPage = pathname.endsWith("/evolution");
  const [period, setPeriod] = useState<DashboardPeriod>(1);
  const [evolutionMetric, setEvolutionMetric] =
    useState<EvolutionMetric>("patrimony");
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(
    null,
  );
  const requestPeriod = isEvolutionPage ? period : 12;
  const { data, accountOverview, monthlyBudget, error } = useDashboardData(
    activeWorkspaceId, requestPeriod, isEvolutionPage, refreshKey, t,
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
  const money = useMemo(
    () =>
      (amount: string) =>
      amountsHidden
        ? "••••"
        : formatExactMoney(
            amount,
            data?.currency_code ?? "EUR",
            locale,
            data?.currency_minor_unit ?? 2,
          ),
    [amountsHidden, data?.currency_code, data?.currency_minor_unit, locale],
  );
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
      color: ["#07875f"],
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
        axisLabel: { color: "#687a71", fontSize: 10 },
        axisLine: { lineStyle: { color: "#dce6e0" } },
      },
      yAxis: {
        type: "value",
        min: Math.min(0, ...values),
        max: Math.max(0, ...values),
        splitNumber: 3,
        axisLabel: {
          color: "#687a71",
          fontSize: 9,
          formatter: (value: number) => money(String(Math.round(value))),
        },
        splitLine: { lineStyle: { color: "#e7eee9" } },
      },
      series: [
        {
          name: metricName,
          type: "line",
          smooth: true,
          showSymbol: true,
          lineStyle: { width: 3 },
          areaStyle: {
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: "rgba(7, 135, 95, 0.24)" },
                { offset: 1, color: "rgba(7, 135, 95, 0.015)" },
              ],
            },
          },
          data: values,
        },
      ],
    };
  }, [evolutionMetric, evolutionPoints, money, monthFormatter, t]);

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
  const evolutionEndpoints =
    evolutionPoints.length > 1
      ? {
          start: evolutionPoints[0]!,
          end: evolutionPoints[evolutionPoints.length - 1]!,
        }
      : null;
  const homeSparkline = data
    ? sparklineCoordinates([
        data.net_worth_at_period_start,
        ...data.net_worth_history.map((point) => point.net_worth),
      ])
    : null;

  return {
    activeWorkspaceId, accountOverview, accountRows, amountsHidden, createSafe,
    currentMonth, data, dateFormatter, error, evolutionDetails, evolutionEndpoints,
    evolutionMetric, evolutionOption, evolutionPoints, evolutionValue, goalAmount,
    goalDialogOpen, goalError, goalNotice, goalProgress, goalTarget, homeSparkline,
    isEvolutionPage, locale, money, monthlyBudget, navigate, openGoalEditor, period,
    regularRows, safeBalance, safeRows, selectedAccountId, setEvolutionMetric,
    setGoalAmount, setGoalDialogOpen, setPeriod, setSelectedAccountId, submitGoal, t,
    toggleAmountsHidden,
  };
}

export type DashboardState = ReturnType<typeof useDashboard>;
