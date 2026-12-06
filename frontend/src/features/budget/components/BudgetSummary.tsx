import { formatPercent } from "../../../shared/utils/budgetPresentation.ts";
import { ProgressBar } from "../../../shared/components/ProgressBar.tsx";
import { Card } from "../../../shared/components/Card.tsx";
import { MoneyAmount } from "../../../shared/components/MoneyAmount.tsx";
import type { BudgetState } from "../hooks/useBudget.ts";
import styles from "./BudgetSummary.module.css";

export function BudgetSummary({ state }: { state: BudgetState }) {
  const { t, data, hasBudget, amountsHidden, locale, currency, minorUnit } =
    state;

  if (!data || !hasBudget) {
    return null;
  }

  const moneyProps = {
    currencyCode: currency,
    minorUnit,
    locale,
    hidden: amountsHidden,
  };

  const { overview } = data;
  const [spentBefore, spentAfter] = t("budgetSpent").split("{amount}");

  return (
    <Card aria-labelledby="budget-summary-title" className={styles.summary}>
      <div className={styles.heading}>
        <h2 id="budget-summary-title">{t("monthlyBudget")}</h2>

        <strong>
          <MoneyAmount value={overview.amount} {...moneyProps} />
        </strong>
      </div>

      <div className={styles.meta}>
        <span>
          {spentBefore}
          <MoneyAmount value={overview.spent} {...moneyProps} />
          {spentAfter}
        </span>

        <strong>{formatPercent(overview.percent, locale)}</strong>
      </div>

      <ProgressBar
        as="div"
        label={t("budgetProgress")}
        value={overview.progress_width}
        valueText={formatPercent(overview.percent, locale)}
        fillClassName={overview.over_budget ? styles.overFill : undefined}
      />

      <p className={styles.remaining}>
        <strong>
          <MoneyAmount value={overview.remaining} {...moneyProps} />
        </strong>{" "}
        {t("available")}
      </p>
    </Card>
  );
}
