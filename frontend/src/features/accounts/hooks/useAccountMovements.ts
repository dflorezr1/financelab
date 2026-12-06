import { useEffect, useMemo, useState } from "react";

import { sumDecimals } from "../../../shared/utils/accountMovements.ts";

import { loadAccountMovements } from "../accountsApi.ts";
import { usePersonalFinanceRefresh } from "../../../shared/hooks/personalFinanceRefresh.ts";

import type {
  Transaction,
  MovementTab,
  AccountMovementRow,
} from "../accountsTypes.ts";

export function useAccountMovements(
  account: { id: string },
  month: string,
  tab: MovementTab,
) {
  const [loaded, setLoaded] = useState<{
    key: string;
    transactions: Transaction[] | null;
  } | null>(null);

  const { refreshKey } = usePersonalFinanceRefresh();
  const key = `${account.id}:${month}`;

  useEffect(() => {
    const controller = new AbortController();

    void loadAccountMovements(account.id, month, controller.signal)
      .then((transactions) => {
        if (!controller.signal.aborted) {
          setLoaded({ key, transactions });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setLoaded({
            key,
            transactions: null,
          });
        }
      });

    return () => controller.abort();
  }, [account.id, key, month, refreshKey]);

  const ready = loaded?.key === key;
  const error = ready && loaded?.transactions === null;

  const rows = useMemo<AccountMovementRow[]>(() => {
    const transactions = ready ? (loaded?.transactions ?? []) : [];

    return transactions
      .map(
        (transaction): AccountMovementRow => ({
          transaction,

          kind:
            transaction.type === "INCOME"
              ? "income"
              : transaction.type === "EXPENSE"
                ? "expense"
                : "transfer",

          amount:
            transaction.source_account_id === account.id
              ? `-${transaction.amount}`
              : transaction.amount,
        }),
      )
      .sort((a, b) => b.transaction.date.localeCompare(a.transaction.date));
  }, [account.id, loaded, ready]);

  const visible = rows.filter((row) => tab === "all" || row.kind === tab);

  const income = sumDecimals(
    visible
      .filter((row) => !row.amount.startsWith("-"))
      .map((row) => row.amount),
  );

  const expense = sumDecimals(
    visible
      .filter((row) => row.amount.startsWith("-"))
      .map((row) => row.amount),
  );

  const net = sumDecimals([income, expense]);

  return {
    ready,
    error,
    visible,
    income,
    expense,
    net,
  };
}
