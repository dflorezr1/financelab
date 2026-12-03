import { EmptyState } from "../../../shared/EmptyState.tsx";
import { LoadingPanel } from "../../../shared/components/Loading.tsx";
import type { CategoriesState } from "../hooks/useCategories.ts";

export function CategoryList({ state }: { state: CategoriesState }) {
  const { t, visibleCategories, loadError } = state;
  return (
    visibleCategories === null ? (
      <LoadingPanel className="surface finance-empty" text={t("loadingCategories")} />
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
    )
  );
}
