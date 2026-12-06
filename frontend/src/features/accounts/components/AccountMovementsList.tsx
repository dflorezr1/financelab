import { Icon } from "../../../shared/Icons.tsx";
import { useI18n } from "../../../shared/useI18n.ts";
import { movementTone as tone } from "../accountsPresentation.ts";
import type { AccountMovementRow } from "../accountsTypes.ts";
import type { TransactionRecord } from "../../transactions/transactionsTypes.ts";
import { Card } from "../../../shared/components/Card.tsx";
import styles from "./AccountMovementsList.module.css";

export function AccountMovementsList({
  ready,
  error,
  visible,
  money,
  onEdit,
}: {
  ready: boolean;
  error: boolean;
  visible: AccountMovementRow[];
  money: (value: string, signed?: boolean) => string;
  onEdit: (transaction: TransactionRecord) => void;
}) {
  const { locale, t } = useI18n();

  const localeName = locale === "es" ? "es-ES" : "en-US";

  return (
    <Card className={styles.list} tabIndex={0} aria-label={t("movements")}>
      {!ready ? (
        <p>{t("loadingTransactions")}</p>
      ) : error ? (
        <p role="alert">{t("transactionsLoadFailed")}</p>
      ) : visible.length === 0 ? (
        <p>{t("noTransactions")}</p>
      ) : (
        visible.map(({ transaction, kind, amount }) => (
          <button
            className={styles.row}
            key={transaction.id}
            onClick={() => onEdit(transaction)}
            aria-label={`${t("editMovement")}: ${transaction.description || t(kind)}`}
            type="button"
          >
            <span
              className={[styles.icon, styles[kind]].filter(Boolean).join(" ")}
            >
              <Icon name={kind} />
            </span>

            <span className={styles.main}>
              <strong>{transaction.description || t(kind)}</strong>

              <time dateTime={transaction.date}>
                {new Intl.DateTimeFormat(localeName, {
                  day: "2-digit",
                  month: "short",
                  timeZone: "UTC",
                }).format(new Date(`${transaction.date}T00:00:00Z`))}
              </time>
            </span>

            <strong className={`${styles.amount} ${styles[tone(amount)]}`}>
              {money(amount, true)}
            </strong>
          </button>
        ))
      )}
    </Card>
  );
}
