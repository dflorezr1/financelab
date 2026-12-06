import type { BudgetState } from "../hooks/useBudget.ts";
import { Card } from "../../../shared/components/Card.tsx";
import { MoneyAmount } from "../../../shared/components/MoneyAmount.tsx";
import styles from "./BudgetBalance.module.css";

export function BudgetBalance({ state }: { state: BudgetState }) {
  const { t, cashFlow, currency, minorUnit, locale, amountsHidden } = state;

  const moneyProps = {
    currencyCode: currency,
    minorUnit,
    locale,
    hidden: amountsHidden,
  };

  return (
    <Card aria-label={t("monthlyBalance")} className={styles.balance}>
      <div className={styles.primary}>
        <span>{t("monthlyBalance")}</span>
        <strong>
          <MoneyAmount value={cashFlow?.savings ?? "0"} {...moneyProps} />
        </strong>
      </div>

      <div className={styles.details}>
        <p className={styles.income}>
          <span>{t("monthlyIncome")}</span>
          <strong>
            <MoneyAmount value={cashFlow?.income ?? "0"} {...moneyProps} />
          </strong>
        </p>

        <p className={styles.expense}>
          <span>{t("monthlyExpenses")}</span>
          <strong>
            <MoneyAmount value={cashFlow?.expenses ?? "0"} {...moneyProps} />
          </strong>
        </p>
      </div>
    </Card>
  );
}
