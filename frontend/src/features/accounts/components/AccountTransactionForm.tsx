import { useEffect, useState } from "react";

import { Dialog } from "../../../shared/components/Dialog.tsx";
import { CategoryManagerDialog } from "../../categories/components/CategoryManagerDialog.tsx";
import { TransactionForm } from "../../transactions/components/TransactionForm.tsx";
import { useTransactions } from "../../transactions/hooks/useTransactions.ts";
import styles from "./AccountMovementsDialog.module.css";

export function AccountTransactionForm({
  accountId,
  onClose,
}: {
  accountId: string;
  onClose: () => void;
}) {
  const transaction = useTransactions(accountId, onClose);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const { closeForm, saving, t } = transaction;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !saving && !categoryOpen) {
        closeForm();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [categoryOpen, closeForm, saving]);

  return (
    <>
      <Dialog
        label={t("newMovementTitle")}
        className={styles.formDialog}
        onClose={closeForm}
        dismissDisabled={saving || categoryOpen}
      >
        {transaction.loadError && (
          <p className={styles.error} role="alert">
            {transaction.loadError}
          </p>
        )}
        <TransactionForm
          {...transaction}
          lockedAccount
          closeLabel={t("close")}
          onNewCategory={() => setCategoryOpen(true)}
        />
      </Dialog>
      {categoryOpen && (
        <CategoryManagerDialog
          initialKind={
            transaction.transactionKind === "income" ? "INCOME" : "EXPENSE"
          }
          initiallyOpen
          onClose={() => setCategoryOpen(false)}
        />
      )}
    </>
  );
}
