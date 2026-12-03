import { Icon } from "../../../shared/Icons.tsx";
import { adjacentMonth, formatMonth } from "../../../shared/utils/budgetPresentation.ts";
import type { BudgetState } from "../hooks/useBudget.ts";

export function BudgetMonthControls({ state }: { state: BudgetState }) {
  const { t, month, setMonth, locale } = state;
  return (
    <div aria-label={t("budgetMonth")} className="budget-month-controls">
      <button
        aria-label={t("previousMonth")}
        className="icon-button budget-month-controls__previous"
        onClick={() => setMonth((value) => adjacentMonth(value, -1))}
        type="button"
      >
        <Icon name="chevron" />
      </button>
      <strong>{formatMonth(month, locale)}</strong>
      <button
        aria-label={t("nextMonth")}
        className="icon-button"
        onClick={() => setMonth((value) => adjacentMonth(value, 1))}
        type="button"
      >
        <Icon name="chevron" />
      </button>
    </div>
  );
}
