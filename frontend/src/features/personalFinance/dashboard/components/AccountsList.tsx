import { NavLink } from "react-router-dom";
import { Icon } from "../../../../shared/Icons.tsx";
import { formatExactMoney } from "../../shared/presentation/accountPresentation.ts";
import { AccountMovementsDialog } from "../../accounts/AccountMovementsDialog.tsx";
import { AccountRow } from "./AccountRow.tsx";
import type { DashboardState } from "../hooks/useDashboard.ts";

export function AccountsList({
  t,
  accountRows,
  regularRows,
  safeRows,
  safeBalance,
  accountOverview,
  amountsHidden,
  locale,
  navigate,
  createSafe,
  selectedAccountId,
  setSelectedAccountId,
  activeWorkspaceId,
}: Pick<
  DashboardState,
  "t"
  | "accountRows"
  | "regularRows"
  | "safeRows"
  | "safeBalance"
  | "accountOverview"
  | "amountsHidden"
  | "locale"
  | "navigate"
  | "createSafe"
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
            {regularRows.map(({ account, balance }) => (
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
            {safeRows.length > 0 && (
              <button
                aria-label={t("accountDetailsFor").replace(
                  "{name}",
                  t("safeBox"),
                )}
                className="dashboard-account"
                onClick={() => navigate("/personal-finance/safe")}
                type="button"
              >
                <span className="dashboard-account__icon">
                  <Icon name="safe" />
                </span>
                <span className="dashboard-account__copy">
                  <strong>{t("safeBox")}</strong>
                </span>
                <strong className="dashboard-account__balance">
                  {amountsHidden
                    ? "••••"
                    : formatExactMoney(
                        safeBalance,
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
            )}
            {safeRows.length === 0 && (
              <button
                className="text-button dashboard-accounts__create-safe"
                onClick={() => void createSafe()}
                type="button"
              >
                <Icon name="safe" /> {t("createSafe")}
              </button>
            )}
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
