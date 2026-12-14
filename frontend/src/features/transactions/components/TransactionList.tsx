import { useState } from "react";

import { EmptyState } from "../../../shared/EmptyState.tsx";
import { LoadingPanel } from "../../../shared/components/Loading.tsx";
import { Card } from "../../../shared/components/Card.tsx";
import { formatMonth } from "../../../shared/utils/budgetPresentation.ts";

import { groupTransactionsByDate } from "../transactionsPresentation.ts";
import { localDate } from "../transactionsHelpers.ts";
import { TransactionRow } from "./TransactionRow.tsx";
import { TransactionEditorDialog } from "./TransactionEditorDialog.tsx";
import type { TransactionRecord } from "../transactionsTypes.ts";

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
  | "isSearching"
>;

export function TransactionList(state: Props) {
  const { loading, t, loadError, data, locale, isSearching } = state;
  const [selected, setSelected] = useState<TransactionRecord | null>(null);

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

  const groups = groupTransactionsByDate(data.transactions);
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayKey = [
    yesterday.getFullYear(),
    String(yesterday.getMonth() + 1).padStart(2, "0"),
    String(yesterday.getDate()).padStart(2, "0"),
  ].join("-");
  const dateFormatter = new Intl.DateTimeFormat(locale === "es" ? "es-ES" : "en-US", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  return (
    <>
      <Card aria-label={t("transactions")} className={styles.list}>
        {groups.map((group, index) => {
          const date = new Date(`${group.date}T00:00:00Z`);
          const firstOfMonth = index === 0 ||
            group.date.slice(0, 7) !== groups[index - 1].date.slice(0, 7);
          const relative = group.date === localDate()
            ? t("today")
            : group.date === yesterdayKey ? t("yesterday") : null;
          return (
            <section key={group.date}>
              {isSearching && firstOfMonth && (
                <h2 className={styles.month}>{formatMonth(group.date, locale)}</h2>
              )}
              <h2 className={styles.day}>
                <time dateTime={group.date}>
                  {relative ? `${relative}, ` : ""}{dateFormatter.format(date)}
                </time>
              </h2>
              {group.transactions.map((transaction) => (
                <TransactionRow
                  {...state}
                  transaction={transaction}
                  key={transaction.id}
                  summary={data.summary}
                  onEdit={setSelected}
                />
              ))}
            </section>
          );
        })}
      </Card>
      {selected && (
        <TransactionEditorDialog
          transaction={selected}
          accounts={data.accounts}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}
