export type DashboardPeriod = 0 | 1 | 3 | 6 | 12;
export type EvolutionMetric = "patrimony" | "income" | "expenses" | "savings";
export type EvolutionPoint = {
  month: string;
  amount: string;
  isPeriodStart?: boolean;
};
