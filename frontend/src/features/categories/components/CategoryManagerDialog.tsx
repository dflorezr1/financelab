import { Button } from "../../../shared/components/Button.tsx";
import { Dialog } from "../../../shared/components/Dialog.tsx";
import { useI18n } from "../../../shared/useI18n.ts";
import { useCategories } from "../hooks/useCategories.ts";
import type { CategoryKind } from "../categoriesTypes.ts";
import { CategoryForm } from "./CategoryForm.tsx";
import { CategoryList } from "./CategoryList.tsx";
import styles from "./CategoryManagerDialog.module.css";

export function CategoryManagerDialog({
  onClose,
  initialKind = "EXPENSE",
  initiallyOpen = false,
}: {
  onClose: () => void;
  initialKind?: CategoryKind;
  initiallyOpen?: boolean;
}) {
  const { t } = useI18n();
  const categories = useCategories(initialKind, initiallyOpen);

  return (
    <Dialog
      label={t("categories")}
      className={styles.dialog}
      dismissDisabled={categories.saving}
      onClose={onClose}
    >
      <div className={styles.heading}>
        <h2>{t("categories")}</h2>
        <Button variant="secondary" disabled={categories.saving} onClick={onClose}>
          {t("cancel")}
        </Button>
      </div>
      {categories.formOpen ? (
        <CategoryForm state={categories} />
      ) : (
        <>
          <Button onClick={() => categories.setFormOpen(true)}>
            {t("newCategory")}
          </Button>
          {categories.loadError && (
            <p className={styles.error} role="alert">
              {categories.loadError}
            </p>
          )}
          <CategoryList state={categories} />
        </>
      )}
    </Dialog>
  );
}
