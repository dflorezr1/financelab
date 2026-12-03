import { Icon } from "../../../shared/Icons.tsx";
import { MoneyAmount } from "../../../shared/components/MoneyAmount.tsx";
import { movementIcon, movementAmount, signedMovementAmount } from "../transactionsPresentation.ts";
import type { AccountSummary, JournalEntryRecord } from "../transactionsTypes.ts";
import type { TransactionsState } from "../hooks/useTransactions.ts";

type Props = Pick<TransactionsState, "t" | "locale" | "amountsHidden" | "canEdit" | "openReversalForm" | "accountsById" | "categoriesById"> & {
  entry: JournalEntryRecord;
  summary: AccountSummary;
};

export function TransactionRow({ entry, summary, t, locale, amountsHidden, canEdit, openReversalForm, accountsById, categoriesById }: Props) {
  const kind = movementIcon(entry);
  return (
    <article className={`finance-entry finance-entry--${kind}`}>
      <div className="finance-entry__heading">
        <span className={`finance-entry__icon finance-entry__icon--${kind}`}>
          <Icon name={kind} />
        </span>
        <div className="finance-entry__main">
          <div className="finance-entry__badges">
            {entry.reversal_of_id && (
              <span className="finance-entry__badge">
                {t("reversal")}
              </span>
            )}
            {entry.opening_account_id && (
              <span className="finance-entry__badge">
                {t("opening_balance")}
              </span>
            )}
            {entry.has_reversal && (
              <span className="finance-entry__badge">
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
        <strong className={`finance-entry__amount finance-entry__amount--${kind}`}>
          {amountsHidden ? "••••" : (
            <MoneyAmount
              value={signedMovementAmount(movementAmount(entry), kind)}
              currencyCode={summary.currency_code}
              locale={locale}
              minorUnit={summary.currency_minor_unit}
            />
          )}
        </strong>
        {canEdit && !entry.reversal_of_id && !entry.has_reversal && (
          <button
            className="text-button finance-entry__reverse"
            onClick={() => openReversalForm(entry)}
            type="button"
          >
            {t("reverse")}
          </button>
        )}
      </div>
      <details className="finance-entry__details">
        <summary>
          {t("movementDetails")}
          <Icon name="chevron" />
        </summary>
        <ul className="finance-entry__postings">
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
    </article>
  );
}
