import { EmptyState } from "../../../shared/EmptyState.tsx";
import { LoadingPanel } from "../../../shared/components/Loading.tsx";
import { Card } from "../../../shared/components/Card.tsx";

import { pageSize } from "../transactionsPresentation.ts";
import { TransactionRow } from "./TransactionRow.tsx";

import type { TransactionsState } from "../hooks/useTransactions.ts";

import styles from "./TransactionList.module.css";

type Props = Pick<
  TransactionsState,
  | "loading"
  | "t"
  | "loadError"
  | "data"
  | "locale"
  | "amountsHidden"
  | "accountsById"
  | "categoriesById"
>;

export function TransactionList(state: Props) {
  const { loading, t, loadError, data } = state;

  if (loading) {
    return (
      <LoadingPanel className={styles.empty} text={t("loadingTransactions")} />
    );
  }

  if (loadError || !data) {
    return null;
  }

  if (data.transactions.length === 0) {
    return (
      <Card className={styles.empty}>
        <EmptyState
          compact
          description={t("noTransactionsDescription")}
          icon="finance"
          title={t("noTransactions")}
        />
      </Card>
    );
  }

  return (
    <Card aria-label={t("transactions")} className={styles.list}>
      {data.transactions.slice(0, pageSize).map((transaction) => (
        <TransactionRow
          {...state}
          transaction={transaction}
          key={transaction.id}
          summary={data.summary}
        />
      ))}
    </Card>
  );
}
