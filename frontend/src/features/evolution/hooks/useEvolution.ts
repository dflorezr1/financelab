import { useEffect, useMemo, useState } from "react";
import type { EChartsOption } from "echarts";

import type { TranslationKey } from "../../../shared/i18nContext.ts";
import { useI18n } from "../../../shared/useI18n.ts";
import { useAmountVisibility } from "../../../shared/hooks/useAmountVisibility.ts";
import { usePersonalFinanceRefresh } from "../../../shared/hooks/personalFinanceRefresh.ts";
import { formatExactMoney } from "../../../shared/utils/accountPresentation.ts";

import { loadEvolution } from "../evolutionApi.ts";
import { evolutionMetricLabels } from "../evolutionConfig.ts";
import { monthLabel, tooltipItems } from "../evolutionHelpers.ts";
import { useEvolutionSelection } from "../evolutionSelection.tsx";

import type { EvolutionData, EvolutionPoint } from "../evolutionTypes.ts";

type LoadedEvolution = {
  key: string;
  data: EvolutionData;
};

type LoadError = {
  key: string;
  message: string;
};

export function useEvolution() {
  const { locale, t } = useI18n();
  const { amountsHidden } = useAmountVisibility();
  const { refreshKey } = usePersonalFinanceRefresh();

  const { period, setPeriod, evolutionMetric, setEvolutionMetric } =
    useEvolutionSelection();

  const [loaded, setLoaded] = useState<LoadedEvolution | null>(null);
  const [loadError, setLoadError] = useState<LoadError | null>(null);

  const requestKey = `${period}:${refreshKey}`;

  const data = loaded?.key === requestKey ? loaded.data : null;

  const error = loadError?.key === requestKey ? loadError.message : null;

  const loading = data === null && error === null;

  useEffect(() => {
    const controller = new AbortController();

    void loadEvolution(period, controller.signal)
      .then((response) => {
        if (controller.signal.aborted) {
          return;
        }

        setLoaded({
          key: requestKey,
          data: response,
        });

        setLoadError(null);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) {
          return;
        }

        setLoadError({
          key: requestKey,
          message:
            cause instanceof Error ? cause.message : t("dashboardLoadFailed"),
        });
      });

    return () => controller.abort();
  }, [period, requestKey, t]);

  const currency = data?.currency ?? "EUR";
  const minorUnit = 2;

  const money = useMemo(
    () => (amount: string) =>
      amountsHidden
        ? "••••"
        : formatExactMoney(amount, currency, locale, minorUnit),
    [amountsHidden, currency, locale, minorUnit],
  );

  const dayFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === "es" ? "es-ES" : "en-US", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }),
    [locale],
  );

  const evolutionPoints = useMemo<EvolutionPoint[]>(() => {
    if (!data) {
      return [];
    }

    if (evolutionMetric === "patrimony") {
      return data.points.map((point, index) => ({
        month: point.day,
        amount: point.net_worth,
        isPeriodStart: index === 0,
      }));
    }

    return data.monthly_cash_flow.map((point) => ({
      month: point.month,
      amount: point[evolutionMetric],
    }));
  }, [data, evolutionMetric]);

  const evolutionValue = data
    ? evolutionMetric === "patrimony"
      ? data.current_net_worth
      : data[evolutionMetric]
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
    const metricName = t(evolutionMetricLabels[evolutionMetric]);

    const values = evolutionPoints.map((point) => Number(point.amount));

    return {
      grid: {
        top: 30,
        right: 20,
        bottom: 22,
        left: 10,
        containLabel: true,
      },

      tooltip: {
        trigger: "axis",
        renderMode: "richText",

        formatter: (params) => {
          const item = tooltipItems(params)[0];

          if (!item) {
            return "";
          }

          const point = evolutionPoints[item.dataIndex];

          if (!point) {
            return "";
          }

          const label =
            evolutionMetric === "patrimony"
              ? dayFormatter.format(new Date(`${point.month}T00:00:00Z`))
              : monthLabel(point.month, locale);

          return `${label}\n${metricName}: ${money(point.amount)}`;
        },
      },

      useUTC: true,

      xAxis: {
        type: "time",
        axisLabel: {
          formatter: (value: number) =>
            monthLabel(new Date(value).toISOString(), locale),
        },
      },

      yAxis: {
        type: "value",
        min: Math.min(0, ...values),
        max: Math.max(0, ...values) || 1,
        splitNumber: 3,

        axisLabel: {
          formatter: (value: number) => money(String(Math.round(value))),
        },
      },

      series: [
        {
          name: metricName,
          type: "line",
          smooth: false,
          showSymbol: evolutionPoints.length <= 31,

          data: evolutionPoints.map((point) => [
            new Date(`${point.month}T00:00:00Z`).getTime(),
            Number(point.amount),
          ]),
        },
      ],
    };
  }, [evolutionMetric, evolutionPoints, money, dayFormatter, locale, t]);

  const evolutionEndpoints =
    evolutionMetric === "patrimony" && evolutionPoints.length > 1
      ? {
          start: evolutionPoints[0]!,
          end: evolutionPoints[evolutionPoints.length - 1]!,
        }
      : null;

  return {
    data,
    error,
    loading,

    currency,
    minorUnit,

    evolutionDetails,
    evolutionEndpoints,
    evolutionMetric,
    amountsHidden,
    evolutionOption,
    evolutionPoints,
    evolutionValue,

    locale,
    money,
    period,
    setEvolutionMetric,
    setPeriod,
    t,
  };
}

export type EvolutionState = ReturnType<typeof useEvolution>;
