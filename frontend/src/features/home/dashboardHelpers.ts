import type { TranslationKey } from "../../shared/i18nContext.ts";
import type { DashboardEntry } from "../../shared/types/dashboard.ts";
import { defaultGoalTarget } from "./dashboardConfig.ts";
import { normalizeGoalTarget } from "./goalPresentation.ts";

export function readGoalPreference(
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

function negateDecimal(value: string): string {
  return value.startsWith("-") ? value.slice(1) : `-${value}`;
}

function absoluteDecimal(value: string): string {
  return value.startsWith("-") ? value.slice(1) : value;
}

export function sparklineCoordinates(values: string[]): string | null {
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

export function movementLabel(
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

export function movementAmount(entry: DashboardEntry): string {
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
