import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import { loadCategories } from "../../categories/categoriesApi.ts";
import type { CategoryRecord } from "../../categories/categoriesTypes.ts";
import { Button } from "../../../shared/components/Button.tsx";
import { Dialog } from "../../../shared/components/Dialog.tsx";
import { MoneyInput } from "../../../shared/components/MoneyInput.tsx";
import { usePersonalFinanceRefresh } from "../../../shared/hooks/personalFinanceRefresh.ts";
import { useI18n } from "../../../shared/useI18n.ts";
import { formatInputAmount } from "../../../shared/utils/accountPresentation.ts";
import { deleteTransaction, updateTransaction } from "../transactionsApi.ts";
import { errorMessage } from "../transactionsHelpers.ts";
import { normalizeTransactionAmount } from "../transactionsPresentation.ts";
import type { TransactionRecord } from "../transactionsTypes.ts";
import styles from "./TransactionEditorDialog.module.css";

export function TransactionEditorDialog({
  transaction,
  onClose,
}: {
  transaction: TransactionRecord;
  onClose: () => void;
}) {
  const { locale, t } = useI18n();
  const { refresh } = usePersonalFinanceRefresh();
  const [amount, setAmount] = useState(() => formatInputAmount(transaction.amount, locale));
  const [amountEdited, setAmountEdited] = useState(false);
  const [categoryId, setCategoryId] = useState(transaction.category_id ?? "");
  const [description, setDescription] = useState(transaction.description ?? "");
  const [date, setDate] = useState(transaction.date);
  const [categories, setCategories] = useState<CategoryRecord[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const isTransfer = transaction.type === "TRANSFER";

  useEffect(() => {
    if (isTransfer) return;
    const controller = new AbortController();
    void loadCategories(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setCategories(result);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError(errorMessage(error, t("categoriesLoadFailed")));
        }
      });
    return () => controller.abort();
  }, [isTransfer, t]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || (!isTransfer && !categories)) return;
    setSaving(true);
    setActionError(null);
    try {
      await updateTransaction(transaction.id, {
        amount: amountEdited ? normalizeTransactionAmount(amount) : transaction.amount,
        category_id: isTransfer ? null : categoryId || null,
        description: description.trim() || null,
        date,
      });
      onClose();
      refresh();
    } catch (error) {
      setActionError(errorMessage(error, t("transactionActionFailed")));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (saving) return;
    setSaving(true);
    setActionError(null);
    try {
      await deleteTransaction(transaction.id);
      onClose();
      refresh();
    } catch (error) {
      setActionError(errorMessage(error, t("transactionActionFailed")));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      label={t("editMovement")}
      className={styles.dialog}
      onClose={onClose}
      dismissDisabled={saving}
    >
      <div className={styles.heading}>
        <h2>{t("editMovement")}</h2>
        <Button variant="secondary" disabled={saving} onClick={onClose}>
          {t("cancel")}
        </Button>
      </div>
      {confirmingDelete ? (
        <div className={styles.form}>
          <p>
            {t(isTransfer ? "deleteTransferConfirm" : "deleteMovementConfirm")}
          </p>
          {actionError && (
            <p className={styles.error} role="alert">{actionError}</p>
          )}
          <div className={styles.actions}>
            <Button
              variant="secondary"
              disabled={saving}
              onClick={() => setConfirmingDelete(false)}
            >
              {t("cancel")}
            </Button>
            <Button
              variant="secondary"
              disabled={saving}
              onClick={() => void remove()}
            >
              {saving ? t("deleting") : t("deleteMovement")}
            </Button>
          </div>
        </div>
      ) : (
        <form className={styles.form} onSubmit={(event) => void save(event)}>
          <label className={styles.field}>
            <span>{t("amount")}</span>
            <MoneyInput
              maxLength={25}
              pattern="(0|[1-9][0-9]*)([.,][0-9]{1,2})?"
              required
              value={amount}
              onValueChange={(value) => {
                setAmount(value);
                setAmountEdited(true);
              }}
            />
          </label>
          {!isTransfer && (
            <label className={styles.field}>
              <span>{t("category")}</span>
              <select
                value={categoryId}
                disabled={!categories}
                onChange={(event) => setCategoryId(event.target.value)}
              >
                <option value="">{t("noCategory")}</option>
                {categories
                  ?.filter((category) => category.type === transaction.type)
                  .map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {loadError && (
            <p className={styles.error} role="alert">{loadError}</p>
          )}
          <label className={styles.field}>
            <span>{t("movementConcept")}</span>
            <input
              maxLength={1000}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>
          <label className={styles.field}>
            <span>{t("date")}</span>
            <input
              type="date"
              required
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </label>
          {actionError && (
            <p className={styles.error} role="alert">{actionError}</p>
          )}
          <div className={styles.actions}>
            <Button
              variant="secondary"
              disabled={saving}
              onClick={() => setConfirmingDelete(true)}
            >
              {t("deleteMovement")}
            </Button>
            <Button disabled={saving || (!isTransfer && !categories)} type="submit">
              {saving ? t("saving") : t("save")}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
