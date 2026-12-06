import { LoadingMessage } from "../../shared/components/Loading.tsx";
import { usePersonalFinanceRefresh } from "../../shared/hooks/personalFinanceRefresh.ts";
import { AccountFormDialog } from "../accounts/components/AccountFormDialog.tsx";
import { useAccountForm } from "../accounts/hooks/useAccountForm.ts";
import { useAuth } from "../auth/useAuth.ts";
import { useDashboard } from "./hooks/useDashboard.ts";
import { NetWorthCard } from "./components/NetWorthCard.tsx";
import { BudgetProgressCard } from "./components/BudgetProgressCard.tsx";
import { AccountsList } from "./components/AccountsList.tsx";
import { GoalDialog } from "./components/GoalDialog.tsx";
import styles from "./HomePage.module.css";

export function HomePage() {
  const dashboard = useDashboard();
  const { user } = useAuth();
  const { refresh } = usePersonalFinanceRefresh();
  const accountForm = useAccountForm(refresh, user?.base_currency ?? "EUR");

  const { data, error, loading, goalDialogOpen, t } = dashboard;

  return (
    <div className={styles.page} tabIndex={0}>
      {error ? (
        <p className={`${styles.message} ${styles.error}`} role="alert">
          {error}
        </p>
      ) : loading ? (
        <LoadingMessage
          className={styles.message}
          text={t("loadingDashboard")}
        />
      ) : data ? (
        <>
          <NetWorthCard {...dashboard} data={data} />

          <BudgetProgressCard {...dashboard} />

          <AccountsList {...dashboard} accountForm={accountForm} />
        </>
      ) : null}

      {goalDialogOpen && <GoalDialog {...dashboard} />}
      {accountForm.formMode && <AccountFormDialog form={accountForm} />}
    </div>
  );
}
