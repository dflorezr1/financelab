import { PageHeader } from "../../shared/PageHeader.tsx";
import { Button } from "../../shared/components/Button.tsx";

import { useCategories } from "./hooks/useCategories.ts";
import { CategoryForm } from "./components/CategoryForm.tsx";
import { CategoryList } from "./components/CategoryList.tsx";

import styles from "./CategoriesPage.module.css";

export function CategoriesPage() {
  const state = useCategories();

  const { t, loadError, actionError, setActionError, setFormOpen } = state;

  return (
    <div className={styles.page} tabIndex={0}>
      <PageHeader
        title={t("categories")}
        description={t("categoriesSubtitle")}
        actions={
          <Button
            onClick={() => {
              setActionError(null);
              setFormOpen(true);
            }}
            type="button"
          >
            {t("newCategory")}
          </Button>
        }
      />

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

      {!loadError && <CategoryList state={state} />}
    </div>
  );
}
