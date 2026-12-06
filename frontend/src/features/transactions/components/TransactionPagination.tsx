import { pageSize } from "../transactionsPresentation.ts";
import type { TransactionsState } from "../hooks/useTransactions.ts";
import { Button } from "../../../shared/components/Button.tsx";
import styles from "./TransactionPagination.module.css";

type Props = Pick<
  TransactionsState,
  "data" | "t" | "offset" | "loading" | "setOffset" | "hasMore"
>;

export function TransactionPagination(state: Props) {
  const { data, t, offset, loading, setOffset, hasMore } = state;
  return (
    <>
      {data && (data.transactions.length > 0 || offset > 0) && (
        <nav aria-label={t("entriesPagination")} className={styles.pagination}>
          <Button
            variant="secondary"
            disabled={offset === 0 || loading}
            onClick={() =>
              setOffset((current) => Math.max(0, current - pageSize))
            }
          >
            {t("previous")}
          </Button>
          <span>
            {t("page")} {offset / pageSize + 1}
          </span>
          <Button
            variant="secondary"
            disabled={!hasMore || loading}
            onClick={() => setOffset((current) => current + pageSize)}
          >
            {t("next")}
          </Button>
        </nav>
      )}
    </>
  );
}
