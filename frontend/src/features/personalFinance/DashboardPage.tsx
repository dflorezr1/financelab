import { useEffect, useMemo, useRef, useState } from "react";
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

import { apiRequest } from "../auth/apiClient.ts";
import { useAuth } from "../auth/useAuth.ts";
import { PageHeader } from "../../shared/PageHeader.tsx";
import type { TranslationKey } from "../../shared/i18nContext.ts";
import { useI18n } from "../../shared/useI18n.ts";
import { formatExactMoney } from "./accountPresentation.ts";
import { usePersonalFinanceRefresh } from "./personalFinanceRefresh.ts";

echarts.use([
  BarChart,
  CanvasRenderer,
  GridComponent,
  LegendComponent,
  LineChart,
  TooltipComponent,
]);

type DashboardPeriod = 3 | 6 | 12 | 24;
type AccountType = "asset" | "liability" | "income" | "expense";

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
};

const periods: DashboardPeriod[] = [3, 6, 12, 24];
const periodLabels: Record<DashboardPeriod, TranslationKey> = {
  3: "last3Months",
  6: "last6Months",
  12: "last12Months",
  24: "last24Months",
};

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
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

function escapeTooltipLabel(value: string): string {
  const entities: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };
  return value.replace(/[&<>"']/g, (character) => entities[character] ?? character);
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
  const { locale, t } = useI18n();
  const { refreshKey } = usePersonalFinanceRefresh();
  const [period, setPeriod] = useState<DashboardPeriod>(12);
  const [loaded, setLoaded] = useState<DashboardLoad | null>(null);
  const [loadError, setLoadError] = useState<{ key: string; message: string } | null>(
    null,
  );
  const requestKey = `${activeWorkspaceId ?? ""}:${period}:${refreshKey}`;
  const data = loaded?.key === requestKey ? loaded.data : null;
  const error = loadError?.key === requestKey ? loadError.message : null;

  useEffect(() => {
    if (!activeWorkspaceId) {
      return;
    }
    const controller = new AbortController();
    void apiRequest<DashboardData>(
      `/workspaces/${activeWorkspaceId}/dashboard?months=${period}`,
      { signal: controller.signal },
    )
      .then((response) => {
        setLoaded({ key: requestKey, data: response });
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
  }, [activeWorkspaceId, period, requestKey, t]);

  const money = useMemo(
    () =>
      (amount: string) =>
        formatExactMoney(
          amount,
          data?.currency_code ?? "EUR",
          locale,
          data?.currency_minor_unit ?? 2,
        ),
    [data?.currency_code, data?.currency_minor_unit, locale],
  );
  const monthFormatter = useMemo(
    () => (value: string) => monthLabel(value, locale),
    [locale],
  );

  const netWorthOption = useMemo<EChartsOption>(() => {
    const history = data?.net_worth_history ?? [];
    return {
      color: ["#83c4a0", "#b3c9b9", "#d89483"],
      grid: { top: 28, right: 18, bottom: 24, left: 12, containLabel: true },
      tooltip: {
        trigger: "axis",
        formatter: (params) => {
          const item = tooltipItems(params)[0];
          if (!item) {
            return "";
          }
          const point = history[item.dataIndex];
          if (!point) {
            return "";
          }
          return [
            monthFormatter(point.month),
            `${t("assets")}: ${money(point.assets)}`,
            `${t("liabilities")}: ${money(point.liabilities)}`,
            `${t("netWorth")}: ${money(point.net_worth)}`,
          ].join("<br/>");
        },
      },
      legend: { bottom: 0, textStyle: { color: "#9ba9a1", fontSize: 10 } },
      xAxis: {
        type: "category",
        data: history.map((point) => monthFormatter(point.month)),
        axisLabel: { color: "#87948d", fontSize: 10 },
        axisLine: { lineStyle: { color: "#29342f" } },
      },
      yAxis: {
        type: "value",
        axisLabel: {
          color: "#87948d",
          fontSize: 9,
          formatter: (value: number) => money(String(Math.round(value))),
        },
        splitLine: { lineStyle: { color: "#25302b" } },
      },
      series: [
        {
          name: t("assets"),
          type: "line",
          smooth: true,
          showSymbol: false,
          data: history.map((point) => Number(point.assets)),
        },
        {
          name: t("netWorth"),
          type: "line",
          smooth: true,
          showSymbol: false,
          lineStyle: { width: 3 },
          data: history.map((point) => Number(point.net_worth)),
        },
        {
          name: t("liabilities"),
          type: "line",
          smooth: true,
          showSymbol: false,
          data: history.map((point) => Number(point.liabilities)),
        },
      ],
    };
  }, [data?.net_worth_history, money, monthFormatter, t]);

  const cashFlowOption = useMemo<EChartsOption>(() => {
    const cashFlow = data?.monthly_cash_flow ?? [];
    return {
      color: ["#83c4a0", "#d89483", "#d9ba78"],
      grid: { top: 28, right: 12, bottom: 24, left: 12, containLabel: true },
      tooltip: {
        trigger: "axis",
        formatter: (params) => {
          const item = tooltipItems(params)[0];
          if (!item) {
            return "";
          }
          const month = cashFlow[item.dataIndex];
          if (!month) {
            return "";
          }
          return [
            monthFormatter(month.month),
            `${t("monthlyIncome")}: ${money(month.income)}`,
            `${t("monthlyExpenses")}: ${money(month.expenses)}`,
            `${t("monthlySavings")}: ${money(month.savings)}`,
          ].join("<br/>");
        },
      },
      legend: { bottom: 0, textStyle: { color: "#9ba9a1", fontSize: 10 } },
      xAxis: {
        type: "category",
        data: cashFlow.map((item) => monthFormatter(item.month)),
        axisLabel: { color: "#87948d", fontSize: 10 },
        axisLine: { lineStyle: { color: "#29342f" } },
      },
      yAxis: {
        type: "value",
        axisLabel: {
          color: "#87948d",
          fontSize: 9,
          formatter: (value: number) => money(String(Math.round(value))),
        },
        splitLine: { lineStyle: { color: "#25302b" } },
      },
      series: [
        {
          name: t("monthlyIncome"),
          type: "bar",
          data: cashFlow.map((item) => Number(item.income)),
        },
        {
          name: t("monthlyExpenses"),
          type: "bar",
          data: cashFlow.map((item) => Number(item.expenses)),
        },
        {
          name: t("monthlySavings"),
          type: "line",
          smooth: true,
          data: cashFlow.map((item) => Number(item.savings)),
        },
      ],
    };
  }, [data?.monthly_cash_flow, money, monthFormatter, t]);

  const expenseOption = useMemo<EChartsOption>(() => {
    const categories = data?.expenses_by_category ?? [];
    return {
      color: ["#d9ba78"],
      grid: { top: 16, right: 18, bottom: 18, left: 12, containLabel: true },
      tooltip: {
        trigger: "axis",
        formatter: (params) => {
          const item = tooltipItems(params)[0];
          if (!item) {
            return "";
          }
          const category = categories[item.dataIndex];
          if (!category) {
            return "";
          }
          return `${escapeTooltipLabel(category.category_name ?? t("none"))}: ${money(category.amount)}`;
        },
      },
      xAxis: {
        type: "value",
        axisLabel: {
          color: "#87948d",
          fontSize: 9,
          formatter: (value: number) => money(String(Math.round(value))),
        },
        splitLine: { lineStyle: { color: "#25302b" } },
      },
      yAxis: {
        type: "category",
        data: categories.map((item) => item.category_name ?? t("none")),
        axisLabel: { color: "#aab6af", fontSize: 10 },
      },
      series: [
        {
          name: t("monthlyExpenses"),
          type: "bar",
          data: categories.map((item) => Number(item.amount)),
        },
      ],
    };
  }, [data?.expenses_by_category, money, t]);

  const compositionOption = useMemo<EChartsOption>(() => {
    const accounts = data?.composition ?? [];
    return {
      color: ["#83c4a0", "#d89483"],
      grid: { top: 16, right: 18, bottom: 18, left: 12, containLabel: true },
      tooltip: {
        trigger: "axis",
        formatter: (params) => {
          const item = tooltipItems(params)[0];
          if (!item) {
            return "";
          }
          const account = accounts[item.dataIndex];
          if (!account) {
            return "";
          }
          const accountLabel = escapeTooltipLabel(account.name);
          return `${accountLabel} (${t(account.account_type)}): ${money(account.amount)}`;
        },
      },
      legend: { top: 0, textStyle: { color: "#9ba9a1", fontSize: 10 } },
      xAxis: {
        type: "value",
        axisLabel: {
          color: "#87948d",
          fontSize: 9,
          formatter: (value: number) => money(String(Math.round(value))),
        },
        splitLine: { lineStyle: { color: "#25302b" } },
      },
      yAxis: {
        type: "category",
        data: accounts.map((item) => item.name),
        axisLabel: { color: "#aab6af", fontSize: 10 },
      },
      series: [
        {
          name: t("assets"),
          type: "bar",
          data: accounts.map((item) =>
            item.account_type === "asset" ? Number(item.amount) : 0,
          ),
        },
        {
          name: t("liabilities"),
          type: "bar",
          data: accounts.map((item) =>
            item.account_type === "liability" ? Number(item.amount) : 0,
          ),
        },
      ],
    };
  }, [data?.composition, money, t]);

  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === "es" ? "es-ES" : "en-US", {
        dateStyle: "medium",
        timeZone: "UTC",
      }),
    [locale],
  );

  return (
    <div className="dashboard-page">
      <PageHeader
        description={t("dashboardSubtitle")}
        title={t("dashboard")}
        actions={
          <label className="dashboard-period">
            <span>{t("period")}</span>
            <select
              onChange={(event) =>
                setPeriod(Number(event.target.value) as DashboardPeriod)
              }
              value={period}
            >
              {periods.map((months) => (
                <option key={months} value={months}>
                  {t(periodLabels[months])}
                </option>
              ))}
            </select>
          </label>
        }
      />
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
      ) : (
        <>
          <section aria-label={t("accountOverview")} className="dashboard-kpis">
            <article className="panel dashboard-kpi">
              <span>{t("netWorth")}</span>
              <strong>{money(data.net_worth)}</strong>
              <small>
                {t("assets")}: {money(data.assets)} · {t("liabilities")}:{" "}
                {money(data.liabilities)}
              </small>
            </article>
            <article className="panel dashboard-kpi">
              <span>{t("incomeAndExpenses")}</span>
              <strong>{money(data.income)}</strong>
              <small>
                {t("monthlyExpenses")}: {money(data.expenses)}
              </small>
            </article>
            <article className="panel dashboard-kpi">
              <span>{t("savingsAmount")}</span>
              <strong>{money(data.savings)}</strong>
              <small>
                {t("savingsRate")}: {formatRate(data.savings_rate, locale)}
              </small>
            </article>
          </section>
          <section className="dashboard-charts">
            <ChartPanel
              emptyText={
                data.net_worth_history.length === 0
                  ? t("noDashboardActivity")
                  : undefined
              }
              option={netWorthOption}
              title={t("netWorthHistory")}
            />
            <ChartPanel
              emptyText={
                data.monthly_cash_flow.every(
                  (item) => item.income === "0" && item.expenses === "0",
                )
                  ? t("noDashboardActivity")
                  : undefined
              }
              option={cashFlowOption}
              title={t("incomeAndExpenses")}
            />
            <ChartPanel
              emptyText={
                data.expenses_by_category.every(
                  (item) => Number(item.amount) === 0,
                )
                  ? t("noExpenseCategories")
                  : undefined
              }
              option={expenseOption}
              title={t("expensesByCategory")}
            />
            <ChartPanel
              emptyText={
                data.composition.every((item) => Number(item.amount) === 0)
                  ? t("noComposition")
                  : undefined
              }
              option={compositionOption}
              title={t("wealthComposition")}
            />
          </section>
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
    </div>
  );
}
