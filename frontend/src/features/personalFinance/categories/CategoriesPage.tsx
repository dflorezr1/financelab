import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import { apiRequest } from "../../auth/apiClient.ts";
import { useAuth } from "../../auth/useAuth.ts";
import { EmptyState } from "../../../shared/EmptyState.tsx";
import { PageHeader } from "../../../shared/PageHeader.tsx";
import { useI18n } from "../../../shared/useI18n.ts";
import { canManageAccounts } from "../shared/presentation/accountPresentation.ts";
import { usePersonalFinanceRefresh } from "../shared/hooks/personalFinanceRefresh.ts";

type CategoryKind = "income" | "expense";

type CategoryRecord = {
  id: string;
  workspace_id: string;
  name: string;
  kind: CategoryKind;
  archived: boolean;
  created_at: string;
  updated_at: string;
};

async function loadCategories(
  workspaceId: string,
  signal: AbortSignal,
): Promise<CategoryRecord[]> {
  const categories: CategoryRecord[] = [];
  let offset = 0;
  while (true) {
    const page = await apiRequest<CategoryRecord[]>(
      `/workspaces/${workspaceId}/categories?limit=500&offset=${offset}`,
      { signal },
    );
    categories.push(...page);
    if (page.length < 500) {
      return categories;
    }
    offset += page.length;
  }
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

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
  const { t } = useI18n();
  const { refreshKey, refresh } = usePersonalFinanceRefresh();
  const [categories, setCategories] = useState<CategoryRecord[] | null>(null);
  const [loadedKey, setLoadedKey] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<CategoryKind>("expense");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!workspaceId) {
      return;
    }
    const controller = new AbortController();
    void loadCategories(workspaceId, controller.signal)
      .then((result) => {
        setCategories(result);
        setLoadedKey(refreshKey);
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setCategories([]);
          setLoadedKey(refreshKey);
          setLoadError(errorMessage(error, t("categoriesLoadFailed")));
        }
      });
    return () => controller.abort();
  }, [refreshKey, t, workspaceId]);

  const visibleCategories =
    loadedKey === refreshKey
      ? categories?.filter((item) => !item.archived) ?? []
      : null;

  async function submitCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId) {
      return;
    }
    setSaving(true);
    setActionError(null);
    try {
      await apiRequest<CategoryRecord>(`/workspaces/${workspaceId}/categories`, {
        method: "POST",
        body: { name, kind },
      });
      setName("");
      setFormOpen(false);
      refresh();
    } catch (error) {
      setActionError(errorMessage(error, t("categoryActionFailed")));
    } finally {
      setSaving(false);
    }
  }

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
      {formOpen && (
        <section className="surface finance-form">
          <div className="accounts-form__heading">
            <h2>{t("newCategory")}</h2>
            <button
              className="text-button"
              onClick={() => setFormOpen(false)}
              type="button"
            >
              {t("cancel")}
            </button>
          </div>
          <form onSubmit={(event) => void submitCategory(event)}>
            <label className="accounts-form__field">
              <span>{t("categoryName")}</span>
              <input
                autoComplete="off"
                maxLength={120}
                onChange={(event) => setName(event.target.value)}
                required
                value={name}
              />
            </label>
            <label className="accounts-form__field">
              <span>{t("categoryType")}</span>
              <select
                onChange={(event) => setKind(event.target.value as CategoryKind)}
                value={kind}
              >
                <option value="income">{t("income")}</option>
                <option value="expense">{t("expense")}</option>
              </select>
            </label>
            {actionError && (
              <p className="form-error" role="alert">
                {actionError}
              </p>
            )}
            <div className="accounts-form__actions">
              <button
                className="primary-button"
                disabled={saving}
                type="submit"
              >
                {saving ? t("saving") : t("save")}
              </button>
            </div>
          </form>
        </section>
      )}
      {visibleCategories === null ? (
        <section aria-live="polite" className="surface finance-empty">
          <p>{t("loadingCategories")}</p>
        </section>
      ) : loadError ? null : visibleCategories.length === 0 ? (
        <section className="surface finance-empty">
          <EmptyState
            compact
            description={t("noCategoriesDescription")}
            icon="finance"
            title={t("noCategories")}
          />
        </section>
      ) : (
        <div className="finance-category-grid">
          {(["income", "expense"] as const).map((categoryKind) => {
            const rows = visibleCategories.filter(
              (category) => category.kind === categoryKind,
            );
            return (
              <section className="surface finance-panel" key={categoryKind}>
                <div className="accounts-group__heading">
                  <h2>
                    {categoryKind === "income"
                      ? t("incomeCategories")
                      : t("expenseCategories")}
                  </h2>
                  <span>{rows.length}</span>
                </div>
                {rows.length ? (
                  <ul className="finance-category-list">
                    {rows.map((category) => (
                      <li key={category.id}>{category.name}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="finance-panel__empty">{t("noCategoriesOfType")}</p>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
