import { useI18n } from "../../../shared/useI18n.ts";
import { canRecordOpeningBalance, formatExactMoney } from "../../../shared/utils/accountPresentation.ts";
import type { AccountRecord } from "../../../shared/utils/accountPresentation.ts";
import type { AccountSummary } from "../accountsTypes.ts";
import type { useAccountForm } from "../hooks/useAccountForm.ts";

export function AccountRow({ account, accountBalance, canEdit, summary, form }: {
  account: AccountRecord;
  accountBalance: AccountSummary["balances"][number] | undefined;
  canEdit: boolean;
  summary: AccountSummary | null;
  form: ReturnType<typeof useAccountForm>;
}) {
  const { locale, t } = useI18n();
  const { beginEdit, beginOpeningBalance, archiveAccount } = form;
  const openingAccount = account.account_subtype === "opening_balance";
  const balance = accountBalance?.balance ?? "0";
  const canOfferOpeningBalance = canRecordOpeningBalance(
    account,
    canEdit,
    accountBalance?.has_opening_balance ?? false,
  );
  return (
    <article
      className={`accounts-row${account.account_type === "liability" ? " accounts-row--liability" : ""}`}
      id={`account-${account.id}`}
      tabIndex={-1}
    >
      <div className="accounts-row__main">
        <div>
          <h3>{account.name}</h3>
          <p>
            {account.institution ||
              (account.account_subtype ? t(account.account_subtype) : t("account"))}
          </p>
        </div>
        {account.archived && (
          <span className="accounts-row__badge">{t("archived")}</span>
        )}
      </div>
      <strong className="accounts-row__balance">
        {formatExactMoney(
          balance,
          summary?.currency_code ?? "",
          locale,
          summary?.currency_minor_unit ?? 2,
        )}
      </strong>
      {canEdit && !account.archived && !openingAccount && (
        <details className="accounts-row__menu">
          <summary>{t("accountActions")}</summary>
          <div className="accounts-row__menu-items">
            {canOfferOpeningBalance && (
              <button
                className="text-button"
                onClick={(event) => {
                  event.currentTarget.closest("details")?.removeAttribute("open");
                  beginOpeningBalance(account);
                }}
                type="button"
              >
                {t("openingBalance")}
              </button>
            )}
            <button
              className="text-button"
              onClick={(event) => {
                event.currentTarget.closest("details")?.removeAttribute("open");
                beginEdit(account);
              }}
              type="button"
            >
              {t("edit")}
            </button>
            <button
              className="text-button accounts-row__archive"
              onClick={(event) => {
                event.currentTarget.closest("details")?.removeAttribute("open");
                void archiveAccount(account);
              }}
              type="button"
            >
              {t("archive")}
            </button>
          </div>
        </details>
      )}
    </article>
  );
}
