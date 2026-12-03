import type { TranslationKey } from "../../../shared/i18nContext.ts";
import type { DashboardPeriod, EvolutionMetric } from "./dashboardTypes.ts";

export const periods: DashboardPeriod[] = [1, 3, 6, 12, 0];
export const defaultGoalTarget = "100000.00";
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
