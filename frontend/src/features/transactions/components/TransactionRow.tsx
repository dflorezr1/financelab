import { Icon } from "../../../shared/Icons.tsx";
import { MoneyAmount } from "../../../shared/components/MoneyAmount.tsx";
import { Button } from "../../../shared/components/Button.tsx";
import { movementIcon, movementAmount, signedMovementAmount } from "../transactionsPresentation.ts";
import type { AccountSummary, JournalEntryRecord } from "../transactionsTypes.ts";
import type { TransactionsState } from "../hooks/useTransactions.ts";
import styles from "./TransactionList.module.css";

type Props = Pick<TransactionsState, "t" | "locale" | "amountsHidden" | "canEdit" | "openReversalForm" | "accountsById" | "categoriesById"> & {
  entry: JournalEntryRecord;
  summary: AccountSummary;
};

export function TransactionRow({ entry, summary, t, locale, amountsHidden, canEdit, openReversalForm, accountsById, categoriesById }: Props) {
  const kind = movementIcon(entry);
  return (
    <article className={styles.row}>
      <div className={styles.heading}>
        <span className={[styles.icon, styles[kind]].filter(Boolean).join(" ")}>
          <Icon name={kind} />
        </span>
        <div className={styles.main}>
          <div className={styles.badges}>
            {entry.reversal_of_id && (
              <span className={styles.badge}>
                {t("reversal")}
              </span>
            )}
            {entry.opening_account_id && (
              <span className={styles.badge}>
                {t("opening_balance")}
              </span>
            )}
            {entry.has_reversal && (
              <span className={styles.badge}>
                {t("reversed")}
              </span>
            )}
          </div>
          <h2>{entry.description}</h2>
          <time dateTime={entry.effective_date}>
            {new Date(`${entry.effective_date}T00:00:00Z`).toLocaleDateString(
              locale === "es" ? "es-ES" : "en-US",
              { timeZone: "UTC" },
            )}
          </time>
        </div>
        <strong className={[styles.amount, styles[kind]].filter(Boolean).join(" ")}>
          {amountsHidden ? "••••" : (
            <MoneyAmount
              value={signedMovementAmount(movementAmount(entry), kind)}
              currencyCode={summary.currency_code}
              locale={locale}
              minorUnit={summary.currency_minor_unit}
            />
          )}
        </strong>
      </div>
      <div className={styles.actions}>
        <details className={styles.details}>
          <summary>
            {t("movementDetails")}
            <Icon name="chevron" />
          </summary>
          <ul className={styles.postings}>
            {entry.postings.map((posting) => {
              const account = accountsById.get(posting.account_id);
              const category = posting.category_id
                ? categoriesById.get(posting.category_id)
                : null;
              return (
                <li key={posting.id}>
                  <span>
                    {account?.name ?? t(posting.account_type)}
                    {category ? ` · ${category.name}` : ""}
                  </span>
                  <strong>
                    <MoneyAmount
                      value={posting.amount}
                      currencyCode={summary.currency_code}
                      locale={locale}
                      minorUnit={summary.currency_minor_unit}
                      hidden={amountsHidden}
                    />
                  </strong>
                </li>
              );
            })}
          </ul>
        </details>
        {canEdit && !entry.reversal_of_id && !entry.has_reversal && (
          <Button
            variant="secondary"
            className={styles.reverse}
            onClick={() => openReversalForm(entry)}
          >
            {t("reverse")}
          </Button>
        )}
      </div>
    </article>
  );
}
