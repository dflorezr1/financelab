import { formatPercent } from "../../../shared/utils/budgetPresentation.ts";
import { ProgressBar } from "../../../shared/components/ProgressBar.tsx";
import { Card } from "../../../shared/components/Card.tsx";
import { MoneyAmount } from "../../../shared/components/MoneyAmount.tsx";
import type { BudgetState } from "../hooks/useBudget.ts";
import styles from "./BudgetSummary.module.css";

export function BudgetSummary({ state }: { state: BudgetState }) {
  const { t, data, hasBudget, amountsHidden, locale } = state;
  if (!data) return null;
  const moneyProps = {
    currencyCode: data.dashboard.currency_code,
    minorUnit: data.dashboard.currency_minor_unit,
    locale,
    hidden: amountsHidden,
  };
  const [spentBefore, spentAfter] = t("budgetSpent").split("{amount}");
  return (
    hasBudget && (
      <Card
        aria-labelledby="budget-summary-title"
        className={styles.summary}
      >
        <div className={styles.heading}>
          <h2 id="budget-summary-title">{t("monthlyBudget")}</h2>
          <strong><MoneyAmount value={data.overview.amount} {...moneyProps} /></strong>
        </div>
        <div className={styles.meta}>
          <span>
            {spentBefore}<MoneyAmount value={data.overview.spent} {...moneyProps} />{spentAfter}
          </span>
          <strong>{formatPercent(data.overview.percent, locale)}</strong>
        </div>
        <ProgressBar
          as="div"
          label={t("budgetProgress")}
          value={data.overview.progress_width}
          valueText={formatPercent(data.overview.percent, locale)}
          fillClassName={data.overview.over_budget ? styles.overFill : undefined}
        />
        <p className={styles.remaining}>
          <strong><MoneyAmount value={data.overview.remaining} {...moneyProps} /></strong>{" "}
          {t("available")}
        </p>
      </Card>
    )
  );
}
