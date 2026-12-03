import type { BudgetState } from "../hooks/useBudget.ts";

export function BudgetBalance({ state }: { state: BudgetState }) {
  const { t, cashFlow, money } = state;
  return (
    <section aria-label={t("monthlyBalance")} className="budget-balance">
      <div className="budget-balance__primary">
        <span>{t("monthlyBalance")}</span>
        <strong>
          {money(cashFlow?.savings ?? "0")}
        </strong>
      </div>
      <div className="budget-balance__details">
        <p className="budget-balance__income">
          <span>{t("monthlyIncome")}</span>
          <strong>{money(cashFlow?.income ?? "0")}</strong>
        </p>
        <p className="budget-balance__expense">
          <span>{t("monthlyExpenses")}</span>
          <strong>{money(cashFlow?.expenses ?? "0")}</strong>
        </p>
      </div>
    </section>
  );
}
