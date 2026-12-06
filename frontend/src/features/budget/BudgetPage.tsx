import { LoadingMessage } from "../../shared/components/Loading.tsx";
import { useBudget } from "./hooks/useBudget.ts";
import { BudgetMonthControls } from "./components/BudgetMonthControls.tsx";
import { BudgetBalance } from "./components/BudgetBalance.tsx";
import { BudgetSummary } from "./components/BudgetSummary.tsx";
import { BudgetCategories } from "./components/BudgetCategories.tsx";
import { BudgetDialog } from "./components/BudgetDialog.tsx";
import styles from "./BudgetPage.module.css";

export function BudgetPage() {
  const state = useBudget();
  const { t, error, loading, data } = state;

  return (
    <div className={styles.page} tabIndex={0}>
      <h1 className={styles.title}>{t("budget")}</h1>

      <BudgetMonthControls state={state} />

      {error ? (
        <p className={`${styles.message} ${styles.error}`} role="alert">
          {error}
        </p>
      ) : loading ? (
        <LoadingMessage className={styles.message} text={t("budgetLoading")} />
      ) : data ? (
        <>
          <BudgetBalance state={state} />
          <BudgetSummary state={state} />
          <BudgetCategories state={state} />
        </>
      ) : null}

      <BudgetDialog state={state} />
    </div>
  );
}
