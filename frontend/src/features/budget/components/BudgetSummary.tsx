import { formatPercent } from "../../../shared/utils/budgetPresentation.ts";
import { ProgressBar } from "../../../shared/components/ProgressBar.tsx";
import type { BudgetState } from "../hooks/useBudget.ts";

export function BudgetSummary({ state }: { state: BudgetState }) {
  const { t, data, hasBudget, money, locale } = state;
  if (!data) return null;
  return (
    hasBudget && (
      <section
        aria-labelledby="budget-summary-title"
        className={`budget-summary${data.overview.over_budget ? " budget-summary--over" : Number(data.overview.percent) >= 80 ? " budget-summary--warning" : ""}`}
      >
        <div className="budget-summary__heading">
          <h2 id="budget-summary-title">{t("monthlyBudget")}</h2>
          <strong>{money(data.overview.amount)}</strong>
        </div>
        <div className="budget-summary__meta">
          <span>
            {t("budgetSpent").replace(
              "{amount}",
              money(data.overview.spent),
            )}
          </span>
          <strong>{formatPercent(data.overview.percent, locale)}</strong>
        </div>
        <ProgressBar
          as="div"
          label={t("budgetProgress")}
          value={data.overview.progress_width}
          className="budget-progress"
          fillClassName="budget-progress__fill"
        />
        <p className="budget-summary__remaining">
          <strong>{money(data.overview.remaining)}</strong>{" "}
          {t("available")}
        </p>
      </section>
    )
  );
}
