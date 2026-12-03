import { apiRequest } from "../auth/apiClient.ts";

export type MonthlyBudgetItem = {
  category_id: string;
  category_name: string;
  month: string;
  amount: string;
  spent: string;
  remaining: string;
  percent: string;
  progress_width: string;
  over_budget: boolean;
};

export type MonthlyBudgetOverview = {
  month: string;
  amount: string;
  spent: string;
  remaining: string;
  percent: string;
  progress_width: string;
  over_budget: boolean;
  items: MonthlyBudgetItem[];
};

export type BudgetCategory = {
  id: string;
  name: string;
  kind: "income" | "expense";
  archived: boolean;
};

export type BudgetDashboardData = {
  currency_code: string;
  currency_minor_unit: number;
  monthly_cash_flow: {
    month: string;
    income: string;
    expenses: string;
    savings: string;
    savings_rate: string | null;
  }[];
};

export function loadBudgetCategories(
  workspaceId: string,
  signal: AbortSignal,
): Promise<BudgetCategory[]> {
  return apiRequest<BudgetCategory[]>(
    `/workspaces/${workspaceId}/categories?limit=500&offset=0`,
    { signal },
  );
}

export function loadBudgetDashboard(
  workspaceId: string,
  rangeEnd: string,
  signal: AbortSignal,
): Promise<BudgetDashboardData> {
  return apiRequest<BudgetDashboardData>(
    `/workspaces/${workspaceId}/dashboard?months=3&date_to=${rangeEnd}`,
    { signal },
  );
}

export function loadMonthlyBudgets(
  workspaceId: string,
  month: string,
  signal?: AbortSignal,
): Promise<MonthlyBudgetOverview> {
  return apiRequest<MonthlyBudgetOverview>(
    `/workspaces/${workspaceId}/budgets?month=${encodeURIComponent(month)}`,
    { signal },
  );
}

export function saveMonthlyBudget(
  workspaceId: string,
  categoryId: string,
  month: string,
  amount: string,
): Promise<MonthlyBudgetOverview> {
  return apiRequest<MonthlyBudgetOverview>(
    `/workspaces/${workspaceId}/budgets/${categoryId}?month=${encodeURIComponent(month)}`,
    {
      method: "PUT",
      body: { amount },
    },
  );
}

export function removeMonthlyBudget(
  workspaceId: string,
  categoryId: string,
  month: string,
): Promise<void> {
  return apiRequest<void>(
    `/workspaces/${workspaceId}/budgets/${categoryId}?month=${encodeURIComponent(month)}`,
    { method: "DELETE" },
  );
}
