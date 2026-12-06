import type { Locale } from "../../shared/i18nContext.ts";
import type { HomeGoal } from "./homeTypes.ts";
import { formatPercent } from "../../shared/utils/budgetPresentation.ts";

export function normalizeGoalTarget(value: string): string | null {
  const normalized = value.trim().replace(",", ".");

  if (!/^\d{1,16}(?:\.\d{1,8})?$/.test(normalized)) {
    return null;
  }

  if (/^0+$/.test(normalized.replace(".", ""))) {
    return null;
  }

  return normalized;
}

export function presentGoalProgress(goal: HomeGoal, locale: Locale) {
  const progress = Number(goal.progress);

  return {
    remaining: goal.remaining_amount,
    percentLabel: formatPercent(goal.progress, locale),
    progressWidth: Number.isFinite(progress)
      ? Math.min(100, Math.max(0, progress))
      : 0,
  };
}
