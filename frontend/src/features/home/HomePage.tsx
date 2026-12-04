import { useAuth } from "../auth/useAuth.ts";
import { canManageAccounts } from "../../shared/utils/accountPresentation.ts";
import { LoadingMessage } from "../../shared/components/Loading.tsx";
import { useDashboard } from "./hooks/useDashboard.ts";
import { NetWorthCard } from "./components/NetWorthCard.tsx";
import { BudgetProgressCard } from "./components/BudgetProgressCard.tsx";
import { AccountsList } from "./components/AccountsList.tsx";
import { GoalDialog } from "./components/GoalDialog.tsx";
import styles from "./HomePage.module.css";

export function HomePage() {
  const { activeWorkspaceId, workspaces } = useAuth();
  const activeWorkspace = workspaces.find(
    (workspace) => workspace.id === activeWorkspaceId,
  );
  return (
    <DashboardWorkspace
      activeWorkspaceId={activeWorkspaceId}
      canEdit={canManageAccounts(activeWorkspace?.role ?? null)}
      key={activeWorkspaceId ?? "no-workspace"}
    />
  );
}

function DashboardWorkspace({
  activeWorkspaceId,
  canEdit,
}: {
  activeWorkspaceId: string | null;
  canEdit: boolean;
}) {
  const dashboard = useDashboard(activeWorkspaceId);
  const { data, error, goalDialogOpen, t } = dashboard;

  return (
    <div className={styles.page} tabIndex={0}>
      {!activeWorkspaceId ? (
        <p className={styles.message}>{t("noWorkspaceSelected")}</p>
      ) : error ? (
        <p className={`${styles.message} ${styles.error}`} role="alert">
          {error}
        </p>
      ) : !data ? (
        <LoadingMessage
          className={styles.message}
          text={t("loadingDashboard")}
        />
      ) : (
        <>
          <NetWorthCard {...dashboard} data={data} />
          <BudgetProgressCard {...dashboard} data={data} />
          <AccountsList {...dashboard} canEdit={canEdit} />
        </>
      )}
      {goalDialogOpen && <GoalDialog {...dashboard} />}
    </div>
  );
}
