import { LoadingMessage } from "../../shared/components/Loading.tsx";
import { useDashboard } from "./hooks/useDashboard.ts";
import { NetWorthCard } from "./components/NetWorthCard.tsx";
import { BudgetProgressCard } from "./components/BudgetProgressCard.tsx";
import { AccountsList } from "./components/AccountsList.tsx";
import { GoalDialog } from "./components/GoalDialog.tsx";
import styles from "./HomePage.module.css";

export function HomePage() {
  const dashboard = useDashboard();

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

          <AccountsList {...dashboard} />
        </>
      ) : null}

      {goalDialogOpen && <GoalDialog {...dashboard} />}
    </div>
  );
}
