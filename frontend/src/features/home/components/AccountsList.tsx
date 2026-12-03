import { NavLink } from "react-router-dom";
import { Icon } from "../../../shared/Icons.tsx";
import { AccountMovementsDialog } from "../../accounts/components/AccountMovementsDialog.tsx";
import { AccountRow } from "./AccountRow.tsx";
import type { DashboardState } from "../hooks/useDashboard.ts";

export function AccountsList({
  t,
  accountRows,
  accountOverview,
  amountsHidden,
  locale,
  selectedAccountId,
  setSelectedAccountId,
  activeWorkspaceId,
}: Pick<
  DashboardState,
  "t"
  | "accountRows"
  | "accountOverview"
  | "amountsHidden"
  | "locale"
  | "selectedAccountId"
  | "setSelectedAccountId"
  | "activeWorkspaceId"
>) {
  return (
    <>
      <section className="dashboard-accounts">
        <div className="dashboard-section-heading">
          <h2>{t("accounts")}</h2>
          <NavLink
            aria-label={t("addAccount")}
            className="dashboard-accounts__add"
            state={{ openNewAccount: true }}
            to="/personal-finance/accounts"
          >
            <Icon name="plus" />
            <span>{t("addAccount")}</span>
          </NavLink>
        </div>
        {accountRows.length === 0 ? (
          <p className="dashboard-accounts__empty">{t("noAccounts")}</p>
        ) : (
          <div
            aria-label={t("accounts")}
            className="dashboard-accounts__list"
            role="region"
            tabIndex={0}
          >
            {accountRows.map(({ account, balance }) => (
              <AccountRow
                key={account.id}
                account={account}
                balance={balance}
                t={t}
                setSelectedAccountId={setSelectedAccountId}
                amountsHidden={amountsHidden}
                accountOverview={accountOverview}
                locale={locale}
              />
            ))}
          </div>
        )}
      </section>
      {selectedAccountId && activeWorkspaceId && accountOverview && (
        <AccountMovementsDialog
          account={
            accountOverview.accounts.find(
              (item) => item.id === selectedAccountId,
            )!
          }
          balance={
            accountRows.find((row) => row.account.id === selectedAccountId)
              ?.balance ?? "0"
          }
          currencyCode={accountOverview.summary.currency_code}
          hidden={amountsHidden}
          minorUnit={accountOverview.summary.currency_minor_unit}
          onClose={() => setSelectedAccountId(null)}
          workspaceId={activeWorkspaceId}
        />
      )}
    </>
  );
}
