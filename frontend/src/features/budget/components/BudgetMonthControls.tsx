import { Icon } from "../../../shared/Icons.tsx";
import {
  adjacentMonth,
  formatMonth,
} from "../../../shared/utils/budgetPresentation.ts";
import type { BudgetState } from "../hooks/useBudget.ts";
import styles from "./BudgetMonthControls.module.css";

export function BudgetMonthControls({ state }: { state: BudgetState }) {
  const { t, month, setMonth, locale, saving, editingCategory } = state;

  const disabled = saving || Boolean(editingCategory);

  return (
    <div aria-label={t("budgetMonth")} className={styles.controls}>
      <button
        aria-label={t("previousMonth")}
        className={styles.previous}
        disabled={disabled}
        onClick={() => setMonth((value) => adjacentMonth(value, -1))}
        type="button"
      >
        <Icon name="chevron" />
      </button>

      <strong>{formatMonth(month, locale)}</strong>

      <button
        aria-label={t("nextMonth")}
        disabled={disabled}
        onClick={() => setMonth((value) => adjacentMonth(value, 1))}
        type="button"
      >
        <Icon name="chevron" />
      </button>
    </div>
  );
}
