import { Icon } from "../../../shared/Icons.tsx";
import { MoneyAmount } from "../../../shared/components/MoneyAmount.tsx";

import {
  movementIcon,
  signedMovementAmount,
} from "../transactionsPresentation.ts";

import type {
  AccountSummary,
  TransactionRecord,
} from "../transactionsTypes.ts";

import type { TransactionsState } from "../hooks/useTransactions.ts";

import styles from "./TransactionList.module.css";

type Props = Pick<
  TransactionsState,
  "t" | "locale" | "amountsHidden" | "accountsById" | "categoriesById"
> & {
  transaction: TransactionRecord;
  summary: AccountSummary;
  onEdit: (transaction: TransactionRecord) => void;
};

export function TransactionRow({
  transaction,
  summary,
  t,
  locale,
  amountsHidden,
  accountsById,
  categoriesById,
  onEdit,
}: Props) {
  const kind = movementIcon(transaction);

  const source = transaction.source_account_id
    ? accountsById.get(transaction.source_account_id)
    : undefined;

  const target = transaction.target_account_id
    ? accountsById.get(transaction.target_account_id)
    : undefined;

  const category = transaction.category_id
    ? categoriesById.get(transaction.category_id)
    : undefined;

  const currency =
    source?.currency ?? target?.currency ?? summary.currency_code;

  const minorUnit =
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
    }).resolvedOptions().maximumFractionDigits ?? 2;
  const subtitle = kind === "transfer"
    ? [source?.name, target?.name].filter(Boolean).join(" → ")
    : [category?.name, source?.name ?? target?.name].filter(Boolean).join(" · ");

  return (
    <button
      className={styles.row}
      onClick={() => onEdit(transaction)}
      title={t("edit")}
      type="button"
    >
      <span className={`${styles.icon} ${styles[kind] ?? ""}`}>
        <Icon name={kind} />
      </span>
      <span className={styles.main}>
        <strong>{transaction.description || t(kind)}</strong>
        {subtitle && <span>{subtitle}</span>}
      </span>
      <strong className={`${styles.amount} ${styles[kind] ?? ""}`}>
        {kind === "income" && !amountsHidden && "+"}
        <MoneyAmount
          value={signedMovementAmount(transaction.amount, kind)}
          currencyCode={currency}
          locale={locale}
          minorUnit={minorUnit}
          hidden={amountsHidden}
        />
      </strong>
    </button>
  );
}
