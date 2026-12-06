export type DashboardPeriod = 0 | 1 | 3 | 6 | 12;

export type EvolutionPeriod = "1m" | "3m" | "6m" | "12m" | "all";

export type EvolutionMetric = "patrimony" | "income" | "expenses" | "savings";

export type EvolutionHistoryPoint = {
  day: string;
  assets: string;
  liabilities: string;
  net_worth: string;
};

export type MonthlyCashFlow = {
  month: string;
  income: string;
  expenses: string;
  savings: string;
};

export type EvolutionData = {
  currency: string;
  period: EvolutionPeriod;

  start_date: string;
  end_date: string;

  initial_net_worth: string;
  current_net_worth: string;

  variation: string;
  variation_percentage: string | null;

  assets: string;
  liabilities: string;

  income: string;
  expenses: string;
  savings: string;

  points: EvolutionHistoryPoint[];
  monthly_cash_flow: MonthlyCashFlow[];

  has_other_currencies: boolean;
};

export type EvolutionPoint = {
  month: string;
  amount: string;
  isPeriodStart?: boolean;
};
