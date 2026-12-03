import { Icon } from "../../../shared/Icons.tsx";
import { useI18n } from "../../../shared/useI18n.ts";
import { movementTone as tone } from "../accountsPresentation.ts";
import type { AccountMovementRow } from "../accountsTypes.ts";
import { Card } from "../../../shared/components/Card.tsx";
import styles from "./AccountMovementsList.module.css";

export function AccountMovementsList({ ready, visible, money }: {
  ready: boolean;
  visible: AccountMovementRow[];
  money: (value: string, signed?: boolean) => string;
}) {
  const { locale, t } = useI18n();
  const localeName = locale === "es" ? "es-ES" : "en-US";
  return (
    <Card className={styles.list} tabIndex={0} aria-label={t("movements")}>
        {!ready ? (
          <p>{t("loadingTransactions")}</p>
        ) : visible.length === 0 ? (
          <p>{t("noTransactions")}</p>
        ) : (
          visible.map(({ entry, kind, amount }) => (
            <div className={styles.row} key={entry.id}>
              <span className={[styles.icon, styles[kind]].filter(Boolean).join(" ")}>
                <Icon name={kind} />
              </span>
              <div className={styles.main}>
                <strong>{entry.description}</strong>
                <time dateTime={entry.effective_date}>
                  {new Intl.DateTimeFormat(localeName, {
                    day: "2-digit",
                    month: "short",
                    timeZone: "UTC",
                  }).format(new Date(`${entry.effective_date}T00:00:00Z`))}
                </time>
              </div>
              <strong className={`${styles.amount} ${styles[tone(amount)]}`}>
                {money(amount, true)}
              </strong>
            </div>
          ))
        )}
    </Card>
  );
}
