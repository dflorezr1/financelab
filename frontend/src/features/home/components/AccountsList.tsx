import { NavLink } from "react-router-dom";
import { Icon } from "../../../shared/Icons.tsx";
import { AccountMovementsDialog } from "../../accounts/components/AccountMovementsDialog.tsx";
import { Card } from "../../../shared/components/Card.tsx";
import { AccountRow } from "./AccountRow.tsx";
import type { DashboardState } from "../hooks/useDashboard.ts";
import styles from "./AccountsList.module.css";

type Props = Pick<
  DashboardState,
  | "t"
  | "accountRows"
  | "amountsHidden"
  | "locale"
  | "selectedAccountId"
  | "setSelectedAccountId"
>;

export function AccountsList({
  t,
  accountRows,
  amountsHidden,
  locale,
  selectedAccountId,
  setSelectedAccountId,
}: Props) {
  const selectedRow = accountRows.find(
    (row) => row.account.id === selectedAccountId,
  );

  const dialogProps = selectedRow
    ? {
        account: selectedRow.account,
        balance: selectedRow.balance,
        currencyCode: selectedRow.account.currency,
        minorUnit: 2,
        canEdit: true,
        hidden: amountsHidden,
        onClose: () => setSelectedAccountId(null),
      }
    : null;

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
          <Card className={styles.empty}>
            <p>{t("noAccounts")}</p>
          </Card>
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
                locale={locale}
              />
            ))}
          </Card>
        )}
      </section>

      {dialogProps && <AccountMovementsDialog {...dialogProps} />}
    </>
  );
}
