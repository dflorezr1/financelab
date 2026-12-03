import type { CategoryKind } from "../categoriesTypes.ts";
import type { CategoriesState } from "../hooks/useCategories.ts";

export function CategoryForm({ state }: { state: CategoriesState }) {
  const { t, formOpen, setFormOpen, name, setName, kind, setKind, saving, actionError, submitCategory } = state;
  return (
    formOpen && (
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
    )
  );
}
