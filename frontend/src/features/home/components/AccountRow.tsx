import { Icon } from "../../../shared/Icons.tsx";
import type { AccountType as LedgerAccountType } from "../../../shared/utils/accountPresentation.ts";
import { BankLogo } from "../../../shared/components/BankLogo.tsx";
import { MoneyAmount } from "../../../shared/components/MoneyAmount.tsx";
import { findBankBrand } from "../../accounts/bankBrands.tsx";
import type { DashboardState } from "../hooks/useDashboard.ts";
import styles from "./AccountsList.module.css";

const accountIcons: Record<
  LedgerAccountType,
  "finance" | "portfolio" | "evolution" | "budget"
> = {
  asset: "finance",
  liability: "finance",
  equity: "portfolio",
  income: "evolution",
  expense: "budget",
};

type Props = Pick<
  DashboardState,
  "t" | "setSelectedAccountId" | "amountsHidden" | "accountOverview" | "locale"
> & DashboardState["accountRows"][number];

export function AccountRow({
  account,
  balance,
  t,
  setSelectedAccountId,
  amountsHidden,
  accountOverview,
  locale,
}: Props) {
  return (
    <button
      aria-label={t("accountDetailsFor").replace(
        "{name}",
        account.name,
      )}
      className={styles.row}
      onClick={() => setSelectedAccountId(account.id)}
      type="button"
    >
      <span className={styles.icon}>
        {findBankBrand(account.institution) ? (
          <BankLogo brand={findBankBrand(account.institution)!} />
        ) : account.institution?.trim() ? (
          <span aria-hidden="true">
            {account.institution.trim().charAt(0).toUpperCase()}
          </span>
        ) : (
          <Icon
            name={
              account.account_subtype === "cash"
                ? "cash"
                : accountIcons[account.account_type]
            }
          />
        )}
      </span>
      <span className={styles.copy}>
        <strong>{account.name}</strong>
        {account.archived && <span className={styles.archived}>{t("archived")}</span>}
      </span>
      <strong className={styles.balance}>
        <MoneyAmount
          value={balance}
          currencyCode={accountOverview?.summary.currency_code ?? "EUR"}
          locale={locale}
          minorUnit={accountOverview?.summary.currency_minor_unit ?? 2}
          hidden={amountsHidden}
        />
      </strong>
      <Icon
        aria-hidden="true"
        className={styles.chevron}
        name="chevron"
      />
    </button>
  );
}
