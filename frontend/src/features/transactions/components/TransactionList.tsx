import { EmptyState } from "../../../shared/EmptyState.tsx";
import { LoadingPanel } from "../../../shared/components/Loading.tsx";
import { Card } from "../../../shared/components/Card.tsx";
import { pageSize } from "../transactionsPresentation.ts";
import { TransactionRow } from "./TransactionRow.tsx";
import type { TransactionsState } from "../hooks/useTransactions.ts";
import styles from "./TransactionList.module.css";

type Props = Pick<TransactionsState,
  "loading"
  | "t"
  | "loadError"
  | "data"
  | "locale"
  | "amountsHidden"
  | "canEdit"
  | "openReversalForm"
  | "accountsById"
  | "categoriesById"
>;

export function TransactionList(state: Props) {
  const { loading, t, loadError, data } = state;
  return (
    <>
      {loading ? (
        <LoadingPanel className={styles.empty} text={t("loadingTransactions")} />
      ) : loadError ? null : data?.entries.length === 0 ? (
        <Card className={styles.empty}>
          <EmptyState
            compact
            description={t("noTransactionsDescription")}
            icon="finance"
            title={t("noTransactions")}
          />
        </Card>
      ) : (
        <Card aria-label={t("transactions")} className={styles.list}>
          {data?.entries.slice(0, pageSize).map((entry) => (
            <TransactionRow {...state} entry={entry} key={entry.id} summary={data.summary} />
          ))}
        </Card>
      )}
    </>
  );
}
