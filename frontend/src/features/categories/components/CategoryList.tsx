import { EmptyState } from "../../../shared/EmptyState.tsx";
import { Icon } from "../../../shared/Icons.tsx";
import { Card } from "../../../shared/components/Card.tsx";
import { LoadingPanel } from "../../../shared/components/Loading.tsx";
import type { CategoriesState } from "../hooks/useCategories.ts";
import styles from "./CategoryList.module.css";

export function CategoryList({ state }: { state: CategoriesState }) {
  const { t, visibleCategories, loadError } = state;
  return (
    visibleCategories === null ? (
      <LoadingPanel text={t("loadingCategories")} />
    ) : loadError ? null : visibleCategories.length === 0 ? (
      <Card>
        <EmptyState
          compact
          description={t("noCategoriesDescription")}
          icon="finance"
          title={t("noCategories")}
        />
      </Card>
    ) : (
      <div className={styles.groups}>
        {(["income", "expense"] as const).map((categoryKind) => {
          const rows = visibleCategories.filter(
            (category) => category.kind === categoryKind,
          );
          return (
            <Card className={styles.group} key={categoryKind}>
              <div className={styles.heading}>
                <h2>
                  {categoryKind === "income"
                    ? t("incomeCategories")
                    : t("expenseCategories")}
                </h2>
                <span>{rows.length}</span>
              </div>
              {rows.length ? (
                <ul className={styles.list}>
                  {rows.map((category) => (
                    <li key={category.id}>
                      <Icon name="tag" />
                      <span>{category.name}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.empty}>{t("noCategoriesOfType")}</p>
              )}
            </Card>
          );
        })}
      </div>
    )
  );
}
