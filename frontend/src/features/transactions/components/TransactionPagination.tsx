import { pageSize } from "../transactionsPresentation.ts";
import type { TransactionsState } from "../hooks/useTransactions.ts";

type Props = Pick<TransactionsState,
  "data"
  | "t"
  | "offset"
  | "loading"
  | "setOffset"
  | "hasMore"
>;

export function TransactionPagination(state: Props) {
  const { data, t, offset, loading, setOffset, hasMore } = state;
  return (
    <>
      {data && data.entries.length > 0 && (
        <nav aria-label={t("entriesPagination")} className="finance-pagination">
          <button
            className="secondary-button"
            disabled={offset === 0 || loading}
            onClick={() => setOffset((current) => Math.max(0, current - pageSize))}
            type="button"
          >
            {t("previous")}
          </button>
          <span>
            {t("page")} {offset / pageSize + 1}
          </span>
          <button
            className="secondary-button"
            disabled={!hasMore || loading}
            onClick={() => setOffset((current) => current + pageSize)}
            type="button"
          >
            {t("next")}
          </button>
        </nav>
      )}
    </>
  );
}
