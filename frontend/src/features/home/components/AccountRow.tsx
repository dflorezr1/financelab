import { Icon } from "../../../shared/Icons.tsx";
import { BankLogo } from "../../../shared/components/BankLogo.tsx";
import { MoneyAmount } from "../../../shared/components/MoneyAmount.tsx";
import { findBankBrand } from "../../accounts/bankBrands.tsx";
import type { DashboardState } from "../hooks/useDashboard.ts";
import styles from "./AccountsList.module.css";

type Props = Pick<
  DashboardState,
  "t" | "setSelectedAccountId" | "amountsHidden" | "locale"
> &
  DashboardState["accountRows"][number];

export function AccountRow({
  account,
  balance,
  t,
  setSelectedAccountId,
  amountsHidden,
  locale,
}: Props) {
  const brand = findBankBrand(account.icon);

  return (
    <button
      aria-label={t("accountDetailsFor").replace("{name}", account.name)}
      className={styles.row}
      onClick={() => setSelectedAccountId(account.id)}
      type="button"
    >
      <span className={styles.icon}>
        {brand ? (
          <BankLogo brand={brand} />
        ) : account.icon?.trim() ? (
          <span aria-hidden="true">
            {account.icon.trim().charAt(0).toUpperCase()}
          </span>
        ) : (
          <Icon name="finance" />
        )}
      </span>

      <span className={styles.copy}>
        <strong>{account.name}</strong>

        {account.is_archived && (
          <span className={styles.archived}>{t("archived")}</span>
        )}
      </span>

      <strong className={styles.balance}>
        <MoneyAmount
          value={balance}
          currencyCode={account.currency}
          minorUnit={2}
          locale={locale}
          hidden={amountsHidden}
        />
      </strong>

      <Icon aria-hidden="true" className={styles.chevron} name="chevron" />
    </button>
  );
}
