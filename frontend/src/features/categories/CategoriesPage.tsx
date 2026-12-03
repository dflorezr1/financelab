import { useAuth } from "../auth/useAuth.ts";
import { EmptyState } from "../../shared/EmptyState.tsx";
import { PageHeader } from "../../shared/PageHeader.tsx";
import { Button } from "../../shared/components/Button.tsx";
import { Card } from "../../shared/components/Card.tsx";
import { canManageAccounts } from "../../shared/utils/accountPresentation.ts";
import { useCategories } from "./hooks/useCategories.ts";
import { CategoryForm } from "./components/CategoryForm.tsx";
import { CategoryList } from "./components/CategoryList.tsx";
import styles from "./CategoriesPage.module.css";

export function CategoriesPage() {
  const { activeWorkspaceId, workspaces } = useAuth();
  const activeWorkspace = workspaces.find(
    (workspace) => workspace.id === activeWorkspaceId,
  );
  return (
    <CategoriesWorkspace
      canEdit={canManageAccounts(activeWorkspace?.role ?? null)}
      key={activeWorkspaceId ?? "no-workspace"}
      workspaceId={activeWorkspaceId}
    />
  );
}

function CategoriesWorkspace({
  canEdit,
  workspaceId,
}: {
  canEdit: boolean;
  workspaceId: string | null;
}) {
  const state = useCategories(workspaceId);
  const { t, loadError, actionError, setActionError, setFormOpen } = state;
  const pageHeader = (
    <PageHeader
      title={t("categories")}
      description={t("categoriesSubtitle")}
      actions={
        canEdit && workspaceId ? (
          <Button
            onClick={() => {
              setActionError(null);
              setFormOpen(true);
            }}
            type="button"
          >
            {t("newCategory")}
          </Button>
        ) : null
      }
    />
  );

  if (!workspaceId) {
    return (
      <div className={styles.page} tabIndex={0}>
        {pageHeader}
        <Card>
          <EmptyState
            compact
            description={t("noWorkspaceSelected")}
            icon="finance"
            title={t("selectWorkspace")}
          />
        </Card>
      </div>
    );
  }

  return (
    <div className={styles.page} tabIndex={0}>
      {pageHeader}
      {loadError && (
        <p className={styles.error} role="alert">
          {loadError}
        </p>
      )}
      {actionError && (
        <p className={styles.error} role="alert">
          {actionError}
        </p>
      )}
      <CategoryForm state={state} />
      <CategoryList state={state} />
    </div>
  );
}
