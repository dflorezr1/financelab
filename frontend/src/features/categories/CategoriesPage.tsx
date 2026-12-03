import { useAuth } from "../auth/useAuth.ts";
import { EmptyState } from "../../shared/EmptyState.tsx";
import { PageHeader } from "../../shared/PageHeader.tsx";
import { canManageAccounts } from "../../shared/utils/accountPresentation.ts";
import { useCategories } from "./hooks/useCategories.ts";
import { CategoryForm } from "./components/CategoryForm.tsx";
import { CategoryList } from "./components/CategoryList.tsx";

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
          <button
            className="primary-button"
            onClick={() => {
              setActionError(null);
              setFormOpen(true);
            }}
            type="button"
          >
            {t("newCategory")}
          </button>
        ) : null
      }
    />
  );

  if (!workspaceId) {
    return (
      <div className="finance-page" tabIndex={0}>
        {pageHeader}
        <section className="surface finance-empty">
          <EmptyState
            compact
            description={t("noWorkspaceSelected")}
            icon="finance"
            title={t("selectWorkspace")}
          />
        </section>
      </div>
    );
  }

  return (
    <div className="finance-page" tabIndex={0}>
      {pageHeader}
      {loadError && (
        <p className="form-error finance-alert" role="alert">
          {loadError}
        </p>
      )}
      {actionError && (
        <p className="form-error finance-alert" role="alert">
          {actionError}
        </p>
      )}
      <CategoryForm state={state} />
      <CategoryList state={state} />
    </div>
  );
}
