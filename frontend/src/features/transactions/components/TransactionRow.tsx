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
};

export function TransactionRow({
  transaction,
  summary,
  t,
  locale,
  amountsHidden,
  accountsById,
  categoriesById,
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

  return (
    <article className={styles.row}>
      <div className={styles.heading}>
        <span className={`${styles.icon} ${styles[kind] ?? ""}`}>
          <Icon name={kind} />
        </span>

        <div className={styles.main}>
          <h2>{transaction.description || t(kind)}</h2>

          <time dateTime={transaction.date}>
            {new Date(`${transaction.date}T00:00:00Z`).toLocaleDateString(
              locale === "es" ? "es-ES" : "en-US",
              { timeZone: "UTC" },
            )}
          </time>
        </div>

        <strong className={`${styles.amount} ${styles[kind] ?? ""}`}>
          <MoneyAmount
            value={signedMovementAmount(transaction.amount, kind)}
            currencyCode={currency}
            locale={locale}
            minorUnit={minorUnit}
            hidden={amountsHidden}
          />
        </strong>
      </div>

      <div className={styles.actions}>
        <details className={styles.details}>
          <summary>
            {t("movementDetails")}
            <Icon name="chevron" />
          </summary>

          <ul className={styles.detailsList}>
            {source && (
              <li>
                <span>{t("fromAccount")}</span>
                <strong>{source.name}</strong>
              </li>
            )}

            {target && (
              <li>
                <span>{t("toAccount")}</span>
                <strong>{target.name}</strong>
              </li>
            )}

            {category && (
              <li>
                <span>{t("category")}</span>
                <strong>{category.name}</strong>
              </li>
            )}
          </ul>
        </details>
      </div>
    </article>
  );
}
