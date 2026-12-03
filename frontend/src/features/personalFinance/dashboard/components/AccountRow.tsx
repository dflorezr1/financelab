import { Icon } from "../../../../shared/Icons.tsx";
import type { AccountType as LedgerAccountType } from "../../shared/presentation/accountPresentation.ts";
import { formatExactMoney } from "../../shared/presentation/accountPresentation.ts";
import { BankLogo, findBankBrand } from "../../accounts/bankBrands.tsx";
import type { DashboardState } from "../hooks/useDashboard.ts";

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
> & DashboardState["regularRows"][number];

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
      className="dashboard-account"
      onClick={() => setSelectedAccountId(account.id)}
      type="button"
    >
      <span className="dashboard-account__icon">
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
      <span className="dashboard-account__copy">
        <strong>{account.name}</strong>
      </span>
      <strong className="dashboard-account__balance">
        {amountsHidden
          ? "••••"
          : formatExactMoney(
              balance,
              accountOverview?.summary.currency_code ?? "EUR",
              locale,
              accountOverview?.summary.currency_minor_unit ?? 2,
            )}
      </strong>
      <Icon
        aria-hidden="true"
        className="dashboard-account__chevron"
        name="chevron"
      />
    </button>
  );
}
