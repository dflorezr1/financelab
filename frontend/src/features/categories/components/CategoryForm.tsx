import { Icon } from "../../../shared/Icons.tsx";
import { Button } from "../../../shared/components/Button.tsx";
import { Card } from "../../../shared/components/Card.tsx";
import type { CategoriesState } from "../hooks/useCategories.ts";
import styles from "./CategoryForm.module.css";

export function CategoryForm({ state }: { state: CategoriesState }) {
  const { t, formOpen, setFormOpen, name, setName, kind, setKind, saving, actionError, submitCategory } = state;
  return (
    formOpen && (
      <Card className={styles.container}>
        <div className={styles.heading}>
          <h2>{t("newCategory")}</h2>
          <Button
            variant="secondary"
            onClick={() => setFormOpen(false)}
          >
            {t("cancel")}
          </Button>
        </div>
        <form className={styles.form} onSubmit={(event) => void submitCategory(event)}>
          <label className={styles.field}>
            <span>{t("categoryName")}</span>
            <input
              autoComplete="off"
              maxLength={120}
              onChange={(event) => setName(event.target.value)}
              required
              value={name}
            />
          </label>
          <fieldset className={styles.fieldset}>
            <legend>{t("categoryType")}</legend>
            <div className={styles.selector}>
              {(["income", "expense"] as const).map((option) => (
                <button
                  aria-pressed={kind === option}
                  className={`${styles.option} ${kind === option ? styles.selected : ""}`}
                  key={option}
                  onClick={() => setKind(option)}
                  type="button"
                >
                  <Icon name={option} />
                  {t(option)}
                </button>
              ))}
            </div>
          </fieldset>
          {actionError && (
            <p className={styles.error} role="alert">
              {actionError}
            </p>
          )}
          <Button className={styles.submit} disabled={saving} type="submit">
            {saving ? t("saving") : t("save")}
          </Button>
        </form>
      </Card>
    )
  );
}
