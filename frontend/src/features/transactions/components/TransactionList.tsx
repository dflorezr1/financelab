import { EmptyState } from "../../../shared/EmptyState.tsx";
import { LoadingPanel } from "../../../shared/components/Loading.tsx";
import { pageSize } from "../transactionsPresentation.ts";
import { TransactionRow } from "./TransactionRow.tsx";
import type { TransactionsState } from "../hooks/useTransactions.ts";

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
        <LoadingPanel className="surface finance-empty" text={t("loadingTransactions")} />
      ) : loadError ? null : data?.entries.length === 0 ? (
        <section className="surface finance-empty">
          <EmptyState
            compact
            description={t("noTransactionsDescription")}
            icon="finance"
            title={t("noTransactions")}
          />
        </section>
      ) : (
        <section aria-label={t("transactions")} className="surface finance-entries">
          {data?.entries.slice(0, pageSize).map((entry) => (
            <TransactionRow {...state} entry={entry} key={entry.id} summary={data.summary} />
          ))}
        </section>
      )}
    </>
  );
}
