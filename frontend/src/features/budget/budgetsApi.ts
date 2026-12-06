import { apiRequest } from "../auth/apiClient.ts";
import { loadCategories } from "../categories/categoriesApi.ts";
import type { CategoryRecord } from "../categories/categoriesTypes.ts";

export type BudgetCategory = CategoryRecord;

export type MonthlyBudgetItem = {
  id: string;
  category_id: string;
  category_name: string;
  month: string;
  amount: string;
  spent: string;
  remaining: string;
  percent: string | null;
  progress_width: string;
  over_budget: boolean;
};

export type MonthlyBudgetOverview = {
  month: string;
  amount: string;
  spent: string;
  remaining: string;
  percent: string | null;
  progress_width: string;
  over_budget: boolean;
  items: MonthlyBudgetItem[];
};

export type MonthlyCashFlow = {
  month: string;
  income: string;
  expenses: string;
  savings: string;
  savings_rate: string | null;
};

type BudgetApiItem = {
  id: string;
  category_id: string;
  category_name: string;
  month: string;
  currency: string;
  limit_amount: string;
  spent_amount: string;
  remaining_amount: string;
  progress: string | null;
};

type BudgetApiOverview = {
  month: string;
  currency: string;
  limit_amount: string;
  spent_amount: string;
  remaining_amount: string;
  progress: string | null;
  cash_flow: MonthlyCashFlow;
  items: BudgetApiItem[];
};

function progressWidth(progress: string | null, overBudget: boolean): string {
  if (progress === null) {
    return overBudget ? "100" : "0";
  }

  return String(Math.max(0, Math.min(100, Number(progress))));
}

export function loadBudgetCategories(signal: AbortSignal) {
  return loadCategories(signal);
}

export async function loadMonthlyBudgets(month: string, signal?: AbortSignal) {
  const monthDate = `${month.slice(0, 7)}-01`;

  const data = await apiRequest<BudgetApiOverview>(
    `/budgets/overview?month=${encodeURIComponent(monthDate)}`,
    { signal },
  );

  const overview: MonthlyBudgetOverview = {
    month: data.month,
    amount: data.limit_amount,
    spent: data.spent_amount,
    remaining: data.remaining_amount,
    percent: data.progress,
    progress_width: progressWidth(
      data.progress,
      data.remaining_amount.startsWith("-"),
    ),
    over_budget: data.remaining_amount.startsWith("-"),

    items: data.items.map((item) => {
      const overBudget = item.remaining_amount.startsWith("-");

      return {
        id: item.id,
        category_id: item.category_id,
        category_name: item.category_name,
        month: item.month,
        amount: item.limit_amount,
        spent: item.spent_amount,
        remaining: item.remaining_amount,
        percent: item.progress,
        progress_width: progressWidth(item.progress, overBudget),
        over_budget: overBudget,
      };
    }),
  };

  return {
    overview,
    currency: data.currency,
    cashFlow: data.cash_flow,
  };
}

export function saveMonthlyBudget(
  categoryId: string,
  month: string,
  amount: string,
  budgetId?: string,
) {
  if (budgetId) {
    return apiRequest<BudgetApiItem>(`/budgets/${budgetId}`, {
      method: "PUT",
      body: {
        limit_amount: amount,
      },
    });
  }

  return apiRequest<BudgetApiItem>("/budgets", {
    method: "POST",
    body: {
      category_id: categoryId,
      month: `${month.slice(0, 7)}-01`,
      limit_amount: amount,
    },
  });
}

export function removeMonthlyBudget(budgetId: string): Promise<void> {
  return apiRequest<void>(`/budgets/${budgetId}`, { method: "DELETE" });
}

export function copyPreviousBudget(month: string): Promise<void> {
  return apiRequest<void>(
    `/budgets/copy-previous?month=${encodeURIComponent(month)}`,
    { method: "POST" },
  );
}
