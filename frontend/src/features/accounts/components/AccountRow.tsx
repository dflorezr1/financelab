import { useI18n } from "../../../shared/useI18n.ts";
import { canRecordOpeningBalance } from "../../../shared/utils/accountPresentation.ts";
import type { AccountRecord } from "../../../shared/utils/accountPresentation.ts";
import { Icon } from "../../../shared/Icons.tsx";
import type { IconName } from "../../../shared/Icons.tsx";
import { BankLogo } from "../../../shared/components/BankLogo.tsx";
import { MoneyAmount } from "../../../shared/components/MoneyAmount.tsx";
import { Button } from "../../../shared/components/Button.tsx";
import { useAmountVisibility } from "../../../shared/hooks/useAmountVisibility.ts";
import { findBankBrand } from "../bankBrands.tsx";
import type { AccountSummary } from "../accountsTypes.ts";
import type { useAccountForm } from "../hooks/useAccountForm.ts";
import styles from "./AccountRow.module.css";

const accountIcons: Record<AccountRecord["account_type"], IconName> = {
  asset: "finance",
  liability: "finance",
  equity: "portfolio",
  income: "evolution",
  expense: "budget",
};

export function AccountRow({ account, accountBalance, canEdit, summary, form }: {
  account: AccountRecord;
  accountBalance: AccountSummary["balances"][number] | undefined;
  canEdit: boolean;
  summary: AccountSummary | null;
  form: ReturnType<typeof useAccountForm>;
}) {
  const { locale, t } = useI18n();
  const { amountsHidden } = useAmountVisibility();
  const brand = findBankBrand(account.institution);
  const { beginEdit, beginOpeningBalance, archiveAccount, restoreAccount } = form;
  const openingAccount = account.account_subtype === "opening_balance";
  const balance = accountBalance?.balance ?? "0";
  const canOfferOpeningBalance = canRecordOpeningBalance(
    account,
    canEdit,
    accountBalance?.has_opening_balance ?? false,
  );
  return (
    <article
      className={styles.row}
      id={`account-${account.id}`}
      tabIndex={-1}
    >
      <span className={styles.icon}>
        {brand ? <BankLogo brand={brand} /> : account.institution?.trim() ? (
          <span aria-hidden="true">{account.institution.trim().charAt(0).toUpperCase()}</span>
        ) : (
          <Icon name={account.account_subtype === "cash" ? "cash" : accountIcons[account.account_type]} />
        )}
      </span>
      <div className={styles.main}>
        <div>
          <h3>{account.name}</h3>
          <p>
            {account.institution ||
              (account.account_subtype ? t(account.account_subtype) : t("account"))}
          </p>
        </div>
        {account.archived && (
          <span className={styles.badge}>{t("archived")}</span>
        )}
      </div>
      <strong className={styles.balance}>
        <MoneyAmount
          value={balance}
          currencyCode={summary?.currency_code ?? ""}
          locale={locale}
          minorUnit={summary?.currency_minor_unit ?? 2}
          hidden={amountsHidden}
        />
      </strong>
      {canEdit && !account.archived && !openingAccount && (
        <details className={styles.menu}>
          <summary>{t("accountActions")}</summary>
          <div className={styles.menuItems}>
            {canOfferOpeningBalance && (
              <Button
                variant="secondary"
                onClick={(event) => {
                  event.currentTarget.closest("details")?.removeAttribute("open");
                  beginOpeningBalance(account);
                }}
                type="button"
              >
                {t("openingBalance")}
              </Button>
            )}
            <Button
              variant="secondary"
              onClick={(event) => {
                event.currentTarget.closest("details")?.removeAttribute("open");
                beginEdit(account);
              }}
              type="button"
            >
              {t("edit")}
            </Button>
            <Button
              variant="secondary"
              onClick={(event) => {
                event.currentTarget.closest("details")?.removeAttribute("open");
                void archiveAccount(account);
              }}
              type="button"
            >
              {t("archive")}
            </Button>
          </div>
        </details>
      )}
      {canEdit && account.archived && !openingAccount && !account.is_internal && (
        <Button
          className={styles.restore}
          variant="secondary"
          onClick={() => void restoreAccount(account)}
          type="button"
        >
          {t("restoreAccount")}
        </Button>
      )}
    </article>
  );
}
