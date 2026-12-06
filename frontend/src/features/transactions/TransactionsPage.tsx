import { useState } from "react";

import { Icon } from "../../shared/Icons.tsx";
import { Button } from "../../shared/components/Button.tsx";
import { CategoryManagerDialog } from "../categories/components/CategoryManagerDialog.tsx";

import { useTransactions } from "./hooks/useTransactions.ts";
import { TransactionForm } from "./components/TransactionForm.tsx";
import { TransactionFilters } from "./components/TransactionFilters.tsx";
import { TransactionList } from "./components/TransactionList.tsx";

import styles from "./TransactionsPage.module.css";

export function TransactionsPage() {
  const transactions = useTransactions();
  const [categoriesMode, setCategoriesMode] = useState<
    "income" | "expense" | null
  >(null);

  const {
    t,
    formOpen,
    closeForm,
    saving,
    openTransactionForm,
    loadError,
    actionError,
  } = transactions;

  return (
    <div className={`${styles.page} ${!formOpen ? styles.listPage : ""}`} tabIndex={0}>
      {!formOpen && (
        <header className={styles.listHeader}>
          <h1>{t("transactions")}</h1>
          <Button className={styles.newButton} onClick={openTransactionForm}>
            <Icon name="plus" />
            {t("newShort")}
          </Button>
        </header>
      )}

      {loadError && (
        <p className={styles.error} role="alert">
          {loadError}
        </p>
      )}

      {actionError && !formOpen && (
        <p className={styles.error} role="alert">
          {actionError}
        </p>
      )}

      <TransactionForm
        {...transactions}
        showCloseButton={false}
        onNewCategory={() => {
          setCategoriesMode(
            transactions.transactionKind === "income" ? "income" : "expense",
          );
        }}
      />

      {formOpen ? (
        <Button variant="secondary" disabled={saving} onClick={closeForm}>
          {t("viewMovements")}
        </Button>
      ) : (
        <>
          <TransactionFilters {...transactions} />
          <div className={styles.results} tabIndex={0}>
            <TransactionList {...transactions} />
          </div>
        </>
      )}

      {categoriesMode && (
        <CategoryManagerDialog
          initialKind={categoriesMode === "income" ? "INCOME" : "EXPENSE"}
          initiallyOpen
          onClose={() => setCategoriesMode(null)}
        />
      )}
    </div>
  );
}
