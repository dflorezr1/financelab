import { NavLink } from "react-router-dom";
import { Icon } from "../../../shared/Icons.tsx";
import { AccountMovementsDialog } from "../../accounts/components/AccountMovementsDialog.tsx";
import { Card } from "../../../shared/components/Card.tsx";
import { AccountRow } from "./AccountRow.tsx";
import type { DashboardState } from "../hooks/useDashboard.ts";
import styles from "./AccountsList.module.css";

export function AccountsList({
  t,
  accountRows,
  accountOverview,
  amountsHidden,
  locale,
  selectedAccountId,
  setSelectedAccountId,
  activeWorkspaceId,
  canEdit,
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
> & { canEdit: boolean }) {
  return (
    <>
      <section className={styles.accounts}>
        <div className={styles.heading}>
          <h2>{t("accounts")}</h2>
          <NavLink
            aria-label={t("addAccount")}
            className={styles.add}
            state={{ openNewAccount: true }}
            to="/personal-finance/accounts"
          >
            <Icon name="plus" />
            <span>{t("addAccount")}</span>
          </NavLink>
        </div>
        {accountRows.length === 0 ? (
          <Card className={styles.empty}><p>{t("noAccounts")}</p></Card>
        ) : (
          <Card
            aria-label={t("accounts")}
            className={styles.list}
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
          </Card>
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
          canEdit={canEdit}
          hidden={amountsHidden}
          minorUnit={accountOverview.summary.currency_minor_unit}
          onClose={() => setSelectedAccountId(null)}
          workspaceId={activeWorkspaceId}
        />
      )}
    </>
  );
}
