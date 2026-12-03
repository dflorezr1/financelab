import { useAuth } from "../auth/useAuth.ts";
import { LoadingMessage } from "../../shared/components/Loading.tsx";
import { canManageAccounts } from "../../shared/utils/accountPresentation.ts";
import { useBudget } from "./hooks/useBudget.ts";
import { BudgetMonthControls } from "./components/BudgetMonthControls.tsx";
import { BudgetBalance } from "./components/BudgetBalance.tsx";
import { BudgetSummary } from "./components/BudgetSummary.tsx";
import { BudgetCategories } from "./components/BudgetCategories.tsx";
import { BudgetDialog } from "./components/BudgetDialog.tsx";
import styles from "./BudgetPage.module.css";

export function BudgetPage() {
  const { activeWorkspaceId, workspaces } = useAuth();
  const activeWorkspace = workspaces.find(
    (workspace) => workspace.id === activeWorkspaceId,
  );
  return (
    <BudgetsWorkspace
      canEdit={canManageAccounts(activeWorkspace?.role ?? null)}
      key={activeWorkspaceId ?? "no-workspace"}
      workspaceId={activeWorkspaceId}
    />
  );
}

function BudgetsWorkspace({ canEdit, workspaceId }: { canEdit: boolean; workspaceId: string | null }) {
  const state = useBudget(workspaceId);
  const { t, error, loading, data } = state;
  return (
    <div className={styles.page} tabIndex={0}>
      <h1 className={styles.title}>{t("budget")}</h1>
      <BudgetMonthControls state={state} />
      {!workspaceId ? (
        <p className={styles.message}>{t("noWorkspaceSelected")}</p>
      ) : error ? (
        <p className={`${styles.message} ${styles.error}`} role="alert">
          {error}
        </p>
      ) : loading ? (
        <LoadingMessage className={styles.message} text={t("budgetLoading")} />
      ) : data ? (
        <>
          <BudgetBalance state={state} />
          <BudgetSummary state={state} />
          <BudgetCategories state={state} canEdit={canEdit} />
        </>
      ) : null}
      <BudgetDialog state={state} />
    </div>
  );
}
