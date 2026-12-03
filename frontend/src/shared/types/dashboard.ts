export type AccountType = "asset" | "liability" | "income" | "expense";
export type DashboardEntry = {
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

export type DashboardData = {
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

