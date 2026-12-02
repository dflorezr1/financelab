import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import * as echarts from "echarts/core";
import { BarChart, LineChart } from "echarts/charts";
import {
  GridComponent,
  LegendComponent,
  TooltipComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { EChartsOption } from "echarts";
import type { CallbackDataParams } from "echarts/types/dist/shared";

import { useAuth } from "../../auth/useAuth.ts";
import { Icon } from "../../../shared/Icons.tsx";
import { PageHeader } from "../../../shared/PageHeader.tsx";
import type { TranslationKey } from "../../../shared/i18nContext.ts";
import { useI18n } from "../../../shared/useI18n.ts";
import { formatExactMoney } from "../shared/presentation/accountPresentation.ts";
import { dashboardAccountRows } from "../shared/presentation/accountPresentation.ts";
import type { AccountType as LedgerAccountType } from "../shared/presentation/accountPresentation.ts";
import { useAmountVisibility } from "../shared/hooks/amountVisibility.tsx";
import { AccountMovementsDialog } from "../accounts/AccountMovementsDialog.tsx";
import { sumDecimals } from "../shared/presentation/accountMovements.ts";
import { isSafeAccount, safeInstitution } from "../shared/presentation/safePresentation.ts";
import { apiRequest } from "../../auth/apiClient.ts";
import { BankLogo, findBankBrand } from "../accounts/bankBrands.tsx";
import { loadAccountOverview } from "../accounts/accountsApi.ts";
import type { AccountOverview } from "../accounts/accountsApi.ts";
import { formatMonth, formatPercent } from "../shared/presentation/budgetPresentation.ts";
import { loadMonthlyBudgets } from "../budgets/budgetsApi.ts";
import type { MonthlyBudgetOverview } from "../budgets/budgetsApi.ts";
import { currentMonthCashFlow } from "./dashboardPresentation.ts";
import {
  calculateGoalProgress,
  normalizeGoalTarget,
} from "./goalPresentation.ts";
import { usePersonalFinanceRefresh } from "../shared/hooks/personalFinanceRefresh.ts";

echarts.use([
  BarChart,
  CanvasRenderer,
  GridComponent,
  LegendComponent,
  LineChart,
  TooltipComponent,
]);

type DashboardPeriod = 0 | 1 | 3 | 6 | 12;
type EvolutionMetric = "patrimony" | "income" | "expenses" | "savings";
type EvolutionPoint = {
  month: string;
  amount: string;
  isPeriodStart?: boolean;
};
type AccountType = "asset" | "liability" | "income" | "expense";
const accountIcons: Record<
  LedgerAccountType,
  "finance" | "portfolio" | "evolution" | "budget"
> = {
  asset: "finance",
  liability: "finance",
  equity: "portfolio",
  income: "evolution",
  expense: "budget",
};

type DashboardEntry = {
  id: string;
  effective_date: string;
  description: string;
  postings: {
    account_type: AccountType | "equity";
    amount: string;
  }[];
  reversal_of_id: string | null;
  opening_account_id: string | null;
};

type DashboardData = {
  workspace_id: string;
  currency_code: string;
  currency_minor_unit: number;
  period_months: number;
  date_from: string;
  date_to: string;
  income: string;
  expenses: string;
  savings: string;
  savings_rate: string | null;
  assets: string;
  liabilities: string;
  net_worth: string;
  net_worth_at_period_start: string;
  net_worth_change: string;
  net_worth_change_rate: string | null;
  monthly_cash_flow: {
    month: string;
    income: string;
    expenses: string;
    savings: string;
    savings_rate: string | null;
  }[];
  net_worth_history: {
    month: string;
    assets: string;
    liabilities: string;
    net_worth: string;
  }[];
  expenses_by_category: {
    category_id: string | null;
    category_name: string | null;
    amount: string;
  }[];
  composition: {
    account_id: string;
    name: string;
    account_type: "asset" | "liability";
    amount: string;
  }[];
  recent_entries: DashboardEntry[];
};

type DashboardLoad = {
  key: string;
  data: DashboardData;
  accountOverview: AccountOverview | null;
  monthlyBudget: MonthlyBudgetOverview | null;
};

const periods: DashboardPeriod[] = [1, 3, 6, 12, 0];
const defaultGoalTarget = "100000.00";
const evolutionMetrics: EvolutionMetric[] = [
  "patrimony",
  "income",
  "expenses",
  "savings",
];
const periodLabels: Record<DashboardPeriod, TranslationKey> = {
  0: "allHistory",
  1: "oneMonth",
  3: "threeMonths",
  6: "sixMonths",
  12: "oneYear",
};
const evolutionMetricLabels: Record<EvolutionMetric, TranslationKey> = {
  patrimony: "evolutionPatrimony",
  income: "evolutionIncome",
  expenses: "evolutionExpenses",
  savings: "evolutionSavings",
};

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function readGoalPreference(
  workspaceId: string | null,
): { target: string; notice: TranslationKey | null } {
  if (!workspaceId) {
    return { target: defaultGoalTarget, notice: null };
  }
  try {
    const savedTarget = window.localStorage.getItem(
      `financelab:financial-goal:${workspaceId}`,
    );
    const normalized = savedTarget
      ? normalizeGoalTarget(savedTarget)
      : defaultGoalTarget;
    return savedTarget && normalized === null
      ? { target: defaultGoalTarget, notice: "goalStorageInvalid" }
      : { target: normalized ?? defaultGoalTarget, notice: null };
  } catch {
    return { target: defaultGoalTarget, notice: "goalStorageUnavailable" };
  }
}

function monthLabel(value: string, locale: "en" | "es"): string {
  return new Intl.DateTimeFormat(locale === "es" ? "es-ES" : "en-US", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(new Date(`${value.slice(0, 7)}-01T00:00:00Z`));
}

function negateDecimal(value: string): string {
  return value.startsWith("-") ? value.slice(1) : `-${value}`;
}

function absoluteDecimal(value: string): string {
  return value.startsWith("-") ? value.slice(1) : value;
}

function sparklineCoordinates(values: string[]): string | null {
  if (values.length < 2) {
    return null;
  }
  const amounts = values.map(Number);
  if (!amounts.every(Number.isFinite)) {
    return null;
  }
  const minimum = Math.min(...amounts);
  const range = Math.max(...amounts) - minimum || 1;
  return amounts
    .map((amount, index) => {
      const x = 2 + (index * 76) / (amounts.length - 1);
      const y = 24 - ((amount - minimum) / range) * 20;
      return `${x},${y}`;
    })
    .join(" ");
}

function movementLabel(
  entry: DashboardEntry,
): "reversal" | "opening_balance" | "income" | "expense" | "transfer" {
  if (entry.reversal_of_id) {
    return "reversal";
  }
  if (entry.opening_account_id) {
    return "opening_balance";
  }
  if (entry.postings.some((posting) => posting.account_type === "income")) {
    return "income";
  }
  if (entry.postings.some((posting) => posting.account_type === "expense")) {
    return "expense";
  }
  return "transfer";
}

function movementAmount(entry: DashboardEntry): string {
  const incomePosting = entry.postings.find(
    (item) => item.account_type === "income",
  );
  const expensePosting = entry.postings.find(
    (item) => item.account_type === "expense",
  );
  if (incomePosting) {
    return negateDecimal(incomePosting.amount);
  }
  if (expensePosting) {
    return expensePosting.amount;
  }
  const posting = entry.postings.find(
    (item) =>
      item.account_type === "asset" || item.account_type === "liability",
  );
  if (!posting) {
    return "0";
  }
  const amount = absoluteDecimal(posting.amount);
  return entry.reversal_of_id ? negateDecimal(amount) : amount;
}

function formatRate(value: string | null, locale: "en" | "es"): string {
  if (value === null) {
    return "—";
  }
  return `${locale === "es" ? value.replace(".", ",") : value}%`;
}

function tooltipItems(
  params: CallbackDataParams | CallbackDataParams[],
): CallbackDataParams[] {
  return Array.isArray(params) ? params : [params];
}

function ChartPanel({
  title,
  option,
  emptyText,
}: {
  title: string;
  option: EChartsOption;
  emptyText?: string;
}) {
  const chartElement = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = chartElement.current;
    if (!element || emptyText) {
      return;
    }
    const chart = echarts.init(element);
    chart.setOption(option);
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(element);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, [emptyText, option]);

  return (
    <section className="panel dashboard-chart">
      <h2>{title}</h2>
      {emptyText ? (
        <p className="dashboard-chart__empty">{emptyText}</p>
      ) : (
        <div
          aria-label={title}
          className="dashboard-chart__canvas"
          ref={chartElement}
          role="img"
        />
      )}
    </section>
  );
}

export function DashboardPage() {
  const { activeWorkspaceId } = useAuth();
  const { pathname } = useLocation();
  return (
    <DashboardWorkspace
      activeWorkspaceId={activeWorkspaceId}
      key={activeWorkspaceId ?? "no-workspace"}
      pathname={pathname}
    />
  );
}

function DashboardWorkspace({
  activeWorkspaceId,
  pathname,
}: {
  activeWorkspaceId: string | null;
  pathname: string;
}) {
  const navigate = useNavigate();
  const { locale, t } = useI18n();
  const { amountsHidden, toggleAmountsHidden } = useAmountVisibility();
  const { refresh, refreshKey } = usePersonalFinanceRefresh();
  const isEvolutionPage = pathname.endsWith("/evolution");
  const [period, setPeriod] = useState<DashboardPeriod>(1);
  const [evolutionMetric, setEvolutionMetric] =
    useState<EvolutionMetric>("patrimony");
  const [loaded, setLoaded] = useState<DashboardLoad | null>(null);
  const [loadError, setLoadError] = useState<{ key: string; message: string } | null>(
    null,
  );
  const [storedGoal] = useState(() => readGoalPreference(activeWorkspaceId));
  const [goalTarget, setGoalTarget] = useState(storedGoal.target);
  const [goalAmount, setGoalAmount] = useState(defaultGoalTarget);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(
    null,
  );
  const [goalDialogOpen, setGoalDialogOpen] = useState(false);
  const [goalError, setGoalError] = useState<string | null>(null);
  const [goalNotice, setGoalNotice] = useState<TranslationKey | null>(
    storedGoal.notice,
  );
  const requestPeriod = isEvolutionPage ? period : 12;
  const requestKey =
    `${activeWorkspaceId ?? ""}:${requestPeriod}:${refreshKey}:${isEvolutionPage ? "evolution" : "home"}`;
  const data = loaded?.key === requestKey ? loaded.data : null;
  const accountOverview =
    loaded?.key === requestKey ? loaded.accountOverview : null;
  const monthlyBudget =
    loaded?.key === requestKey ? loaded.monthlyBudget : null;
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

  useEffect(() => {
    if (!goalDialogOpen) {
    return;
    }
    function handleEscape(event: KeyboardEvent) {
    if (event.key === "Escape") {
      setGoalDialogOpen(false);
    }
    }
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [goalDialogOpen]);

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

  function openGoalEditor() {
    setGoalAmount(goalTarget);
    setGoalError(null);
    setGoalDialogOpen(true);
  }

  function submitGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = normalizeGoalTarget(goalAmount);
    if (!normalized) {
      setGoalError(t("goalInvalid"));
      return;
    }
    if (!activeWorkspaceId) {
      return;
    }
    setGoalTarget(normalized);
    setGoalDialogOpen(false);
    setGoalError(null);
    setGoalNotice(null);
    try {
      window.localStorage.setItem(
        `financelab:financial-goal:${activeWorkspaceId}`,
        normalized,
      );
    } catch {
      setGoalNotice("goalSaveFailed");
    }
  }

  return (
    <div
      className={`dashboard-page${isEvolutionPage ? " dashboard-page--evolution" : " dashboard-page--home"}`}
      tabIndex={0}
    >
      {isEvolutionPage && (
        <PageHeader
          description={t("dashboardSubtitle")}
          title={t("evolution")}
        />
      )}
      {isEvolutionPage && (
        <div className="dashboard-evolution-controls">
          <div
            aria-label={t("evolutionMetric")}
            className="dashboard-evolution-metrics"
            role="group"
          >
            {evolutionMetrics.map((metric) => (
              <button
                aria-pressed={evolutionMetric === metric}
                className={
                  evolutionMetric === metric
                    ? "dashboard-evolution-metrics__option dashboard-evolution-metrics__option--active"
                    : "dashboard-evolution-metrics__option"
                }
                key={metric}
                onClick={() => setEvolutionMetric(metric)}
                type="button"
              >
                {t(evolutionMetricLabels[metric])}
              </button>
            ))}
          </div>
          <div
            aria-label={t("period")}
            className="dashboard-evolution-periods"
            role="group"
          >
            {periods.map((months) => (
              <button
                aria-pressed={period === months}
                className={
                  period === months
                    ? "dashboard-evolution-periods__option dashboard-evolution-periods__option--active"
                    : "dashboard-evolution-periods__option"
                }
                key={months}
                onClick={() => setPeriod(months)}
                type="button"
              >
                {t(periodLabels[months])}
              </button>
            ))}
          </div>
        </div>
      )}
      {!activeWorkspaceId ? (
        <p className="dashboard-message">{t("noWorkspaceSelected")}</p>
      ) : error ? (
        <p className="dashboard-message dashboard-message--error" role="alert">
          {error}
        </p>
      ) : !data ? (
        <p className="dashboard-message" aria-live="polite">
          {t("loadingDashboard")}
        </p>
      ) : isEvolutionPage ? (
        <section
          aria-label={t("accountOverview")}
          className="dashboard-evolution-card"
        >
          <div className="dashboard-evolution-summary">
            <div className="dashboard-evolution-summary__primary">
              <span>{t(evolutionMetricLabels[evolutionMetric])}</span>
              <strong>{money(evolutionValue)}</strong>
            </div>
            {evolutionMetric === "patrimony" && (
              <div
                className={`dashboard-evolution-summary__change${data.net_worth_change.startsWith("-") ? " dashboard-evolution-summary__change--negative" : ""}`}
              >
                <span>{t("periodChange")}</span>
                <strong>{money(data.net_worth_change)}</strong>
                <small>
                  {formatRate(data.net_worth_change_rate, locale)}
                </small>
              </div>
            )}
            <div className="dashboard-evolution-summary__details">
              {evolutionDetails.map(([label, amount]) => (
                <p key={label}>
                  <span>{t(label)}</span>
                  <strong>{amount}</strong>
                </p>
              ))}
            </div>
          </div>
          <div className="dashboard-evolution-chart">
            {evolutionEndpoints && (
              <div className="dashboard-evolution-endpoints">
                <span>
                  <small>{t("periodStart")}</small>
                  <strong>{money(evolutionEndpoints.start.amount)}</strong>
                </span>
                <span>
                  <small>{t("periodEnd")}</small>
                  <strong>{money(evolutionEndpoints.end.amount)}</strong>
                </span>
              </div>
            )}
            <ChartPanel
              emptyText={
                evolutionPoints.every((point) => Number(point.amount) === 0)
                  ? t("noDashboardActivity")
                  : undefined
              }
              option={evolutionOption}
              title={t(evolutionMetricLabels[evolutionMetric])}
            />
          </div>
        </section>
      ) : (
        <>
          <section
            aria-labelledby="total-assets-title"
            className="dashboard-net-worth"
          >
            <div className="dashboard-net-worth__heading">
              <p id="total-assets-title">{t("registeredWealth")}</p>
              <button
                aria-label={t(amountsHidden ? "showAmounts" : "hideAmounts")}
                aria-pressed={amountsHidden}
                className="dashboard-net-worth__visibility"
                onClick={toggleAmountsHidden}
                type="button"
              >
                <Icon name={amountsHidden ? "eyeOff" : "eye"} />
              </button>
            </div>
              <div className="dashboard-net-worth__value">
                <strong>{money(data.net_worth)}</strong>
                {homeSparkline && (
                  <svg
                    aria-hidden="true"
                    className="dashboard-net-worth__sparkline"
                    preserveAspectRatio="none"
                    viewBox="0 0 80 28"
                  >
                    <polyline points={homeSparkline} />
                  </svg>
                )}
              </div>
            {goalProgress && (
              <section aria-label={t("financialGoal")} className="dashboard-goal">
                <button
                  aria-label={t("manageGoal")}
                  className="dashboard-goal__trigger"
                  onClick={openGoalEditor}
                  type="button"
                >
                  <span className="dashboard-goal__heading">
                    <span className="dashboard-goal__title">
                      {t("goalTarget")}
                    </span>
                    <strong>{money(goalTarget)}</strong>
                    <Icon name="edit" />
                  </span>
                  <span className="dashboard-goal__progress">
                    <span
                      aria-label={t("goalProgress")}
                      aria-valuemax={100}
                      aria-valuemin={0}
                      aria-valuenow={goalProgress.progressWidth}
                      aria-valuetext={goalProgress.percentLabel}
                      className="dashboard-goal__track"
                      role="progressbar"
                    >
                      <span
                        className="dashboard-goal__fill"
                        style={{ width: `${goalProgress.progressWidth}%` }}
                      />
                    </span>
                    <strong>{goalProgress.percentLabel}</strong>
                  </span>
                </button>
                {goalNotice && (
                  <p className="dashboard-goal__notice" role="status">
                    {t(goalNotice)}
                  </p>
                )}
              </section>
            )}
          </section>
          <NavLink
            aria-label={`${t("monthlyBudget")}: ${formatMonth(currentMonth?.month ?? data.date_to, locale, false)}`}
            className={`dashboard-budget${monthlyBudget?.over_budget ? " dashboard-budget--over" : ""}`}
            to="/budget"
          >
            <div className="dashboard-budget__top">
              <div className="dashboard-budget__heading">
                <span className="dashboard-budget__icon">
                  <Icon name="pie" />
                </span>
                <span className="dashboard-budget__title">
                  <strong>
                    {t("budgetForMonth").replace(
                      "{month}",
                      formatMonth(currentMonth?.month ?? data.date_to, locale, false),
                    )}
                  </strong>
                </span>
              </div>
              {monthlyBudget && (
                <div className="dashboard-budget__summary">
                  <strong>
                    {formatPercent(
                      monthlyBudget.items.length > 0 ? monthlyBudget.percent : null,
                      locale,
                    )}
                  </strong>
                  <span>{t("budgetConsumed")}</span>
                </div>
              )}
              <Icon className="dashboard-budget__arrow" name="chevron" />
            </div>
            {monthlyBudget ? (
              <>
                <span
                  aria-label={t("budgetProgress")}
                  aria-valuemax={100}
                  aria-valuemin={0}
                  aria-valuenow={Number(monthlyBudget.progress_width)}
                  aria-valuetext={
                    monthlyBudget.items.length === 0
                      ? t("noBudgetLimits")
                      : undefined
                  }
                  className="dashboard-budget__track"
                  role="progressbar"
                >
                  <span
                    className="dashboard-budget__fill"
                    style={{ width: `${monthlyBudget.progress_width}%` }}
                  />
                </span>
                {monthlyBudget.items.length > 0 ? (
                  <div className="dashboard-budget__amounts">
                    <span>
                      {t("budgetSpent").replace("{amount}", money(monthlyBudget.spent))}
                    </span>
                    <span>
                      {t("spentOf")} {money(monthlyBudget.amount)}
                    </span>
                  </div>
                ) : (
                  <p className="dashboard-budget__empty dashboard-budget__empty--center">
                    {t("budgetNoLimit")}
                  </p>
                )}
              </>
            ) : (
              <p className="dashboard-budget__empty">{t("noBudgetLimits")}</p>
            )}
          </NavLink>
          <section className="dashboard-accounts">
            <div className="dashboard-section-heading">
              <h2>{t("accounts")}</h2>
              <NavLink
                aria-label={t("addAccount")}
                className="dashboard-accounts__add"
                state={{ openNewAccount: true }}
                to="/personal-finance/accounts"
              >
                <Icon name="plus" />
                <span>{t("addAccount")}</span>
              </NavLink>
            </div>
            {accountRows.length === 0 ? (
              <p className="dashboard-accounts__empty">{t("noAccounts")}</p>
            ) : (
              <div
                aria-label={t("accounts")}
                className="dashboard-accounts__list"
                role="region"
                tabIndex={0}
              >
                {regularRows.map(({ account, balance }) => (
                  <button
                    aria-label={t("accountDetailsFor").replace(
                      "{name}",
                      account.name,
                    )}
                    className="dashboard-account"
                    key={account.id}
                    onClick={() => setSelectedAccountId(account.id)}
                    type="button"
                  >
                    <span className="dashboard-account__icon">
                      {findBankBrand(account.institution) ? (
                        <BankLogo brand={findBankBrand(account.institution)!} />
                      ) : account.institution?.trim() ? (
                        <span aria-hidden="true">
                          {account.institution.trim().charAt(0).toUpperCase()}
                        </span>
                      ) : (
                        <Icon
                          name={
                            account.account_subtype === "cash"
                              ? "cash"
                              : accountIcons[account.account_type]
                          }
                        />
                      )}
                    </span>
                    <span className="dashboard-account__copy">
                      <strong>{account.name}</strong>
                    </span>
                    <strong className="dashboard-account__balance">
                      {amountsHidden
                        ? "••••"
                        : formatExactMoney(
                            balance,
                            accountOverview?.summary.currency_code ?? "EUR",
                            locale,
                            accountOverview?.summary.currency_minor_unit ?? 2,
                          )}
                    </strong>
                    <Icon
                      aria-hidden="true"
                      className="dashboard-account__chevron"
                      name="chevron"
                    />
                  </button>
                ))}
                {safeRows.length > 0 && (
                  <button
                    aria-label={t("accountDetailsFor").replace(
                      "{name}",
                      t("safeBox"),
                    )}
                    className="dashboard-account"
                    onClick={() => navigate("/personal-finance/safe")}
                    type="button"
                  >
                    <span className="dashboard-account__icon">
                      <Icon name="safe" />
                    </span>
                    <span className="dashboard-account__copy">
                      <strong>{t("safeBox")}</strong>
                    </span>
                    <strong className="dashboard-account__balance">
                      {amountsHidden
                        ? "••••"
                        : formatExactMoney(
                            safeBalance,
                            accountOverview?.summary.currency_code ?? "EUR",
                            locale,
                            accountOverview?.summary.currency_minor_unit ?? 2,
                          )}
                    </strong>
                    <Icon
                      aria-hidden="true"
                      className="dashboard-account__chevron"
                      name="chevron"
                    />
                  </button>
                )}
                {safeRows.length === 0 && (
                  <button
                    className="text-button dashboard-accounts__create-safe"
                    onClick={() => void createSafe()}
                    type="button"
                  >
                    <Icon name="safe" /> {t("createSafe")}
                  </button>
                )}
              </div>
            )}
          </section>
          {selectedAccountId && activeWorkspaceId && accountOverview && (
            <AccountMovementsDialog
              account={
                accountOverview.accounts.find(
                  (item) => item.id === selectedAccountId,
                )!
              }
              balance={
                accountRows.find((row) => row.account.id === selectedAccountId)
                  ?.balance ?? "0"
              }
              currencyCode={accountOverview.summary.currency_code}
              hidden={amountsHidden}
              minorUnit={accountOverview.summary.currency_minor_unit}
              onClose={() => setSelectedAccountId(null)}
              workspaceId={activeWorkspaceId}
            />
          )}
          <section className="panel dashboard-recent">
            <div className="dashboard-section-heading">
              <h2>{t("recentMovements")}</h2>
              <span>
                {dateFormatter.format(new Date(`${data.date_from}T00:00:00Z`))}
                {" – "}
                {dateFormatter.format(new Date(`${data.date_to}T00:00:00Z`))}
              </span>
            </div>
            {data.recent_entries.length === 0 ? (
              <p className="dashboard-chart__empty">
                {t("noRecentMovements")}
              </p>
            ) : (
              <div className="dashboard-recent__list">
                {data.recent_entries.map((entry) => (
                  <article className="dashboard-recent__row" key={entry.id}>
                    <time dateTime={entry.effective_date}>
                      {dateFormatter.format(
                        new Date(`${entry.effective_date}T00:00:00Z`),
                      )}
                    </time>
                    <span className="dashboard-recent__description">
                      {entry.description}
                    </span>
                    <span className="dashboard-recent__type">
                      {t(movementLabel(entry))}
                    </span>
                    <strong>{money(movementAmount(entry))}</strong>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}
      {goalDialogOpen && (
        <div
          className="dashboard-goal__backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setGoalDialogOpen(false);
            }
          }}
        >
          <section
            aria-labelledby="goal-dialog-title"
            aria-modal="true"
            className="dashboard-goal__dialog"
            role="dialog"
          >
            <div className="dashboard-goal__dialog-heading">
              <h2 id="goal-dialog-title">{t("editGoal")}</h2>
              <button
                aria-label={t("cancel")}
                className="icon-button"
                onClick={() => setGoalDialogOpen(false)}
                type="button"
              >
                <Icon name="close" />
              </button>
            </div>
            <form
              className="dashboard-goal__form"
              onSubmit={submitGoal}
            >
              <label htmlFor="goal-target">{t("goalTarget")}</label>
              <input
                autoComplete="off"
                id="goal-target"
                inputMode="decimal"
                onChange={(event) => setGoalAmount(event.target.value)}
                pattern="[0-9]+([.,][0-9]{1,2})?"
                placeholder="100000,00"
                required
                value={goalAmount}
              />
              {goalError && (
                <p className="form-error" role="alert">
                  {goalError}
                </p>
              )}
              <div className="dashboard-goal__dialog-actions">
                <button
                  className="secondary-button"
                  onClick={() => setGoalDialogOpen(false)}
                  type="button"
                >
                  {t("cancel")}
                </button>
                <button className="primary-button" type="submit">
                  {t("save")}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
