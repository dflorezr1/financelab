import type { TranslationKey } from "../../shared/i18nContext.ts";
import type { EChartsOption } from "echarts";
import type { DashboardPeriod, EvolutionMetric } from "./evolutionTypes.ts";

export const periods: DashboardPeriod[] = [1, 3, 6, 12, 0];
export const evolutionMetrics: EvolutionMetric[] = [
  "patrimony",
  "income",
  "expenses",
  "savings",
];
export const periodLabels: Record<DashboardPeriod, TranslationKey> = {
  0: "allHistory",
  1: "oneMonth",
  3: "threeMonths",
  6: "sixMonths",
  12: "oneYear",
};
export const evolutionMetricLabels: Record<EvolutionMetric, TranslationKey> = {
  patrimony: "evolutionPatrimony",
  income: "evolutionIncome",
  expenses: "evolutionExpenses",
  savings: "evolutionSavings",
};

export const metricColorToken: Record<EvolutionMetric, string> = {
  patrimony: "--fl-color-brand",
  income: "--fl-color-income",
  expenses: "--fl-color-expense",
  savings: "--fl-color-primary",
};

export function chartTheme(color: string, label: string, grid: string): EChartsOption {
  return {
    color: [color],
    xAxis: {
      axisLabel: { color: label, fontSize: 11 },
      axisLine: { lineStyle: { color: grid } },
    },
    yAxis: {
      axisLabel: { color: label, fontSize: 11 },
      splitLine: { lineStyle: { color: grid } },
    },
    series: [{
      type: "line",
      lineStyle: { color, width: 3 },
      itemStyle: { color },
      areaStyle: {
        opacity: 0.22,
        color: {
          type: "linear", x: 0, y: 0, x2: 0, y2: 1,
          colorStops: [
            { offset: 0, color },
            { offset: 1, color: "transparent" },
          ],
        },
      },
    }],
  };
}
