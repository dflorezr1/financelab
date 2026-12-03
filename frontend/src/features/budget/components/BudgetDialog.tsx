import { Icon } from "../../../shared/Icons.tsx";
import { Dialog } from "../../../shared/components/Dialog.tsx";
import { Button } from "../../../shared/components/Button.tsx";
import type { BudgetState } from "../hooks/useBudget.ts";
import styles from "./BudgetDialog.module.css";

export function BudgetDialog({ state }: { state: BudgetState }) {
  const {
    t, data, editingCategory, setEditingCategory, saving, confirmingDelete,
    setConfirmingDelete, selectedBudget, hasBudget, actionError, setActionError,
    deleteBudget, submitBudget, availableCategories, amount, setAmount,
  } = state;
  return (
    editingCategory && (
      <Dialog
        className={styles.dialog}
        labelledBy="budget-dialog-title"
        onClose={() => setEditingCategory("")}
        dismissDisabled={saving}
      >
        <div className={styles.heading}>
          <h2 id="budget-dialog-title">
            {t(
              confirmingDelete
                ? "deleteBudget"
                : selectedBudget
                ? "editBudgetLimits"
                : hasBudget
                  ? "addBudgetLimit"
                  : "configureBudget",
            )}
          </h2>
          <button
            aria-label={t("cancel")}
            className={styles.close}
            disabled={saving}
            onClick={() => setEditingCategory("")}
            type="button"
          >
            <Icon name="close" />
          </button>
        </div>
        {confirmingDelete && selectedBudget ? (
          <div className={styles.confirmation}>
            <p>
              {t("deleteBudgetConfirm").replace(
                "{category}",
                selectedBudget.category_name,
              )}
            </p>
            {actionError && (
              <p className={styles.error} role="alert">
                {actionError}
              </p>
            )}
            <div className={styles.actions}>
              <Button
                variant="secondary"
                disabled={saving}
                onClick={() => {
                  setConfirmingDelete(false);
                  setActionError(null);
                }}
                type="button"
              >
                {t("cancel")}
              </Button>
              <Button
                variant="secondary"
                className={styles.delete}
                disabled={saving}
                onClick={() => void deleteBudget()}
                type="button"
              >
                {saving ? t("saving") : t("deleteBudget")}
              </Button>
            </div>
          </div>
        ) : (
          <form className={styles.form} onSubmit={(event) => void submitBudget(event)}>
            <label className={styles.field}>
              <span>{t("category")}</span>
              <select
                disabled={Boolean(selectedBudget)}
                onChange={(event) => setEditingCategory(event.target.value)}
                required
                value={editingCategory}
              >
                {!selectedBudget && (
                  <option value="">{t("selectCategory")}</option>
                )}
                {availableCategories
                  .filter(
                    (category) =>
                      selectedBudget ||
                      !data?.overview.items.some(
                        (item) => item.category_id === category.id,
                      ),
                  )
                  .map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className={styles.field}>
              <span>{t("monthlyLimit")}</span>
              <input
                autoComplete="off"
                autoFocus
                inputMode="decimal"
                onChange={(event) => setAmount(event.target.value)}
                pattern="(?:0|[1-9][0-9]{0,11})(?:[.,][0-9]{1,2})?"
                placeholder="0,00"
                required
                value={amount}
              />
            </label>
            {actionError && (
              <p className={styles.error} role="alert">
                {actionError}
              </p>
            )}
            <div className={styles.actions}>
              {selectedBudget && (
                <Button
                  variant="secondary"
                  className={styles.delete}
                  disabled={saving}
                  onClick={() => {
                    setActionError(null);
                    setConfirmingDelete(true);
                  }}
                  type="button"
                >
                  {t("deleteBudget")}
                </Button>
              )}
              <Button
                variant="secondary"
                disabled={saving}
                onClick={() => setEditingCategory("")}
                type="button"
              >
                {t("cancel")}
              </Button>
              <Button
                disabled={saving}
                type="submit"
              >
                {saving ? t("saving") : t("save")}
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    )
  );
}
