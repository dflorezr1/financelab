import { useAuth } from "../auth/useAuth.ts";
import { LoadingMessage } from "../../shared/components/Loading.tsx";
import { useDashboard } from "./hooks/useDashboard.ts";
import { NetWorthCard } from "./components/NetWorthCard.tsx";
import { BudgetProgressCard } from "./components/BudgetProgressCard.tsx";
import { AccountsList } from "./components/AccountsList.tsx";
import { RecentMovements } from "./components/RecentMovements.tsx";
import { GoalDialog } from "./components/GoalDialog.tsx";
import styles from "./HomePage.module.css";

export function HomePage() {
  const { activeWorkspaceId } = useAuth();
  return (
    <DashboardWorkspace
      activeWorkspaceId={activeWorkspaceId}
      key={activeWorkspaceId ?? "no-workspace"}
    />
  );
}

function DashboardWorkspace({
  activeWorkspaceId,
}: {
  activeWorkspaceId: string | null;
}) {
  const dashboard = useDashboard(activeWorkspaceId);
  const { data, error, goalDialogOpen, t } = dashboard;

  return (
    <div
      className={styles.page}
      tabIndex={0}
    >
      {!activeWorkspaceId ? (
        <p className={styles.message}>{t("noWorkspaceSelected")}</p>
      ) : error ? (
        <p className={`${styles.message} ${styles.error}`} role="alert">
          {error}
        </p>
      ) : !data ? (
        <LoadingMessage className={styles.message} text={t("loadingDashboard")} />
      ) : (
        <>
          <NetWorthCard {...dashboard} data={data} />
          <BudgetProgressCard {...dashboard} data={data} />
          <AccountsList {...dashboard} />
          <RecentMovements {...dashboard} data={data} />
        </>
      )}
      {goalDialogOpen && <GoalDialog {...dashboard} />}
    </div>
  );
}
