import { Icon } from "../../../shared/Icons.tsx";
import { AccountMovementsDialog } from "../../accounts/components/AccountMovementsDialog.tsx";
import type { useAccountForm } from "../../accounts/hooks/useAccountForm.ts";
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
  | "data"
> & { accountForm: ReturnType<typeof useAccountForm> };

export function AccountsList({
  t,
  accountRows,
  amountsHidden,
  locale,
  selectedAccountId,
  setSelectedAccountId,
  data,
  accountForm,
}: Props) {
  const archivedRows = (data?.accounts ?? [])
    .filter((account) => account.is_archived)
    .map((account) => ({ account, balance: account.balance }));
  const selectedRow = [...accountRows, ...archivedRows].find(
    (row) => row.account.id === selectedAccountId,
  );

  const dialogProps = selectedRow
    ? {
        account: selectedRow.account,
        accounts: data?.accounts ?? [],
        balance: selectedRow.balance,
        hidden: amountsHidden,
        editingAccount: accountForm.formMode?.kind === "edit",
        onClose: () => setSelectedAccountId(null),
        onEdit: () => accountForm.beginEdit(selectedRow.account),
      }
    : null;

  return (
    <>
      <section className={styles.accounts}>
        <div className={styles.heading}>
          <h2>{t("accounts")}</h2>

          <button
            aria-label={t("addAccount")}
            className={styles.add}
            onClick={accountForm.beginCreate}
            type="button"
          >
            <Icon name="plus" />
            <span>{t("addAccount")}</span>
          </button>
        </div>

        {accountRows.length === 0 && archivedRows.length === 0 ? (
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
            {accountRows.length === 0 && <p>{t("noAccounts")}</p>}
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
            {archivedRows.length > 0 && (
              <details className={styles.archivedGroup}>
                <summary>{t("archivedAccounts")}</summary>
                {archivedRows.map(({ account, balance }) => (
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
              </details>
            )}
          </Card>
        )}
      </section>

      {dialogProps && <AccountMovementsDialog {...dialogProps} />}
    </>
  );
}
