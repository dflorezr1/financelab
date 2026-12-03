import { Icon } from "../../../shared/Icons.tsx";
import { useI18n } from "../../../shared/useI18n.ts";
import { movementTone as tone } from "../accountsPresentation.ts";
import type { AccountMovementRow } from "../accountsTypes.ts";

export function AccountMovementsList({ ready, visible, money }: {
  ready: boolean;
  visible: AccountMovementRow[];
  money: (value: string, signed?: boolean) => string;
}) {
  const { locale, t } = useI18n();
  const localeName = locale === "es" ? "es-ES" : "en-US";
  return (
    <>
      <div className="account-movements__head">
        <span>{t("date")}</span>
        <span>{t("concept")}</span>
        <span>{t("amount")}</span>
      </div>
      <div className="account-movements__list" tabIndex={0}>
        {!ready ? (
          <p>{t("loadingTransactions")}</p>
        ) : visible.length === 0 ? (
          <p>{t("noTransactions")}</p>
        ) : (
          visible.map(({ entry, kind, amount }) => (
            <div className="account-movements__row" key={entry.id}>
              <time dateTime={entry.effective_date}>
                {new Intl.DateTimeFormat(localeName, {
                  day: "2-digit",
                  month: "short",
                  timeZone: "UTC",
                }).format(new Date(`${entry.effective_date}T00:00:00Z`))}
              </time>
              <span className={`account-movements__icon account-movements__icon--${kind}`}>
                <Icon name={kind} />
              </span>
              <span className="account-movements__concept">
                {entry.description}
              </span>
              <strong
                className={`account-movements__amount account-movements__amount--${tone(amount)}`}
              >
                {money(amount, true)}
              </strong>
            </div>
          ))
        )}
      </div>
    </>
  );
}
