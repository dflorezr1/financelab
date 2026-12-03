import { useI18n } from "../../../shared/useI18n.ts";
import type { AccountsByType } from "../../../shared/utils/accountPresentation.ts";
import { accountSections } from "../accountsPresentation.ts";
import type { AccountSummary } from "../accountsTypes.ts";
import type { useAccountForm } from "../hooks/useAccountForm.ts";
import { AccountRow } from "./AccountRow.tsx";

export function AccountsList({ accountsByType, balances, canEdit, summary, form }: {
  accountsByType: AccountsByType;
  balances: Map<string, AccountSummary["balances"][number]>;
  canEdit: boolean;
  summary: AccountSummary | null;
  form: ReturnType<typeof useAccountForm>;
}) {
  const { t } = useI18n();
  return (
    <div className="accounts-sections">
      {accountSections.map(({ type, title }) => {
        const rows = accountsByType[type];
        if (rows.length === 0) {
          return null;
        }
        return (
          <section className="surface accounts-group" key={type}>
            <div className="accounts-group__heading">
              <h2>{t(title)}</h2>
              <span>{rows.length}</span>
            </div>
            {type === "liability" && (
              <p className="accounts-group__note">
                {t("liabilityBalanceHint")}
              </p>
            )}
            <div className="accounts-group__list">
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
          </section>
        );
      })}
    </div>
  );
}
