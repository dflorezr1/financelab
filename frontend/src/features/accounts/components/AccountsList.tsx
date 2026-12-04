import { useI18n } from "../../../shared/useI18n.ts";
import type { AccountsByType } from "../../../shared/utils/accountPresentation.ts";
import { accountSections } from "../accountsPresentation.ts";
import type { AccountSummary } from "../accountsTypes.ts";
import type { useAccountForm } from "../hooks/useAccountForm.ts";
import { AccountRow } from "./AccountRow.tsx";
import { Card } from "../../../shared/components/Card.tsx";
import styles from "./AccountsList.module.css";

export function AccountsList({ accountsByType, balances, canEdit, summary, form }: {
  accountsByType: AccountsByType;
  balances: Map<string, AccountSummary["balances"][number]>;
  canEdit: boolean;
  summary: AccountSummary | null;
  form: ReturnType<typeof useAccountForm>;
}) {
  const { t } = useI18n();
  const archivedAccounts = accountSections.flatMap(({ type }) =>
    accountsByType[type].filter((account) => account.archived),
  );
  return (
    <div className={styles.sections}>
      {accountSections.map(({ type, title }) => {
        const rows = accountsByType[type].filter((account) => !account.archived);
        if (rows.length === 0) {
          return null;
        }
        return (
          <Card className={styles.group} key={type}>
            <div className={styles.heading}>
              <h2>{t(title)}</h2>
              <span>{rows.length}</span>
            </div>
            {type === "liability" && (
              <p className={styles.note}>
                {t("liabilityBalanceHint")}
              </p>
            )}
            <div className={styles.list}>
              {rows.map((account) => (
                <AccountRow
                  key={account.id}
                  account={account}
                  accountBalance={balances.get(account.id)}
                  canEdit={canEdit}
                  summary={summary}
                  form={form}
                />
              ))}
            </div>
          </Card>
        );
      })}
      {archivedAccounts.length > 0 && (
        <Card className={styles.group}>
          <div className={styles.heading}>
            <h2>{t("archivedAccounts")}</h2>
            <span>{archivedAccounts.length}</span>
          </div>
          <div className={styles.list}>
            {archivedAccounts.map((account) => (
              <AccountRow
                key={account.id}
                account={account}
                accountBalance={balances.get(account.id)}
                canEdit={canEdit}
                summary={summary}
                form={form}
              />
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
