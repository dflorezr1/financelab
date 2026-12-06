import { PageHeader } from "../../shared/PageHeader.tsx";
import { MoneySummary } from "../../shared/components/MoneySummary.tsx";
import { Button } from "../../shared/components/Button.tsx";

import { useTransactions } from "./hooks/useTransactions.ts";
import { TransactionForm } from "./components/TransactionForm.tsx";
import { TransactionFilters } from "./components/TransactionFilters.tsx";
import { TransactionList } from "./components/TransactionList.tsx";
import { TransactionPagination } from "./components/TransactionPagination.tsx";

import styles from "./TransactionsPage.module.css";

export function TransactionsPage() {
  const transactions = useTransactions();

  const {
    t,
    locale,
    amountsHidden,
    formOpen,
    openTransactionForm,
    loadError,
    actionError,
    data,
  } = transactions;

  return (
    <div className={styles.page} tabIndex={0}>
      {!formOpen && (
        <PageHeader
          title={t("transactions")}
          description={t("transactionsSubtitle")}
          actions={
            <Button onClick={openTransactionForm}>{t("newTransaction")}</Button>
          }
        />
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

      {!formOpen && data && (
        <MoneySummary
          label={t("accountOverview")}
          items={(
            [
              ["assets", data.summary.assets],
              ["liabilities", data.summary.liabilities],
              ["netWorth", data.summary.net_worth],
            ] as const
          ).map(([key, value]) => ({
            key,
            label: t(key),
            value,
          }))}
          currencyCode={data.summary.currency_code}
          minorUnit={data.summary.currency_minor_unit}
          locale={locale}
          hidden={amountsHidden}
        />
      )}

      <TransactionForm {...transactions} />

      <TransactionFilters {...transactions} />
      <TransactionList {...transactions} />
      <TransactionPagination {...transactions} />
    </div>
  );
}
