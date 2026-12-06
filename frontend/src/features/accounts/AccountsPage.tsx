import { useEffect } from "react";
import { useLocation } from "react-router-dom";

import { useAuth } from "../auth/useAuth.ts";
import { EmptyState } from "../../shared/EmptyState.tsx";
import { PageHeader } from "../../shared/PageHeader.tsx";
import { LoadingPanel } from "../../shared/components/Loading.tsx";
import { Button } from "../../shared/components/Button.tsx";
import { Card } from "../../shared/components/Card.tsx";
import { useI18n } from "../../shared/useI18n.ts";
import { usePersonalFinanceRefresh } from "../../shared/hooks/personalFinanceRefresh.ts";
import { hasAccounts } from "../../shared/utils/accountPresentation.ts";

import { AccountsList } from "./components/AccountsList.tsx";
import { AccountsSummary } from "./components/AccountsSummary.tsx";
import { AccountFormDialog } from "./components/AccountFormDialog.tsx";
import { useAccountsData } from "./hooks/useAccountsData.ts";
import { useAccountForm } from "./hooks/useAccountForm.ts";

import styles from "./AccountsPage.module.css";

export function AccountsPage() {
  const { user } = useAuth();
  const location = useLocation();
  const { t } = useI18n();

  const { refreshKey, refresh } = usePersonalFinanceRefresh();

  const { state } = location;

  const openNewAccount =
    typeof state === "object" &&
    state !== null &&
    "openNewAccount" in state &&
    state.openNewAccount === true;

  const { currentData, summary, loadError, loading, accountsByType } =
    useAccountsData(refreshKey);

  const form = useAccountForm(
    openNewAccount,
    refresh,
    user?.base_currency ?? "EUR",
  );

  const { actionError, formMode, beginCreate } = form;

  useEffect(() => {
    if (!currentData || !location.hash) {
      return;
    }

    const accountRow = document.getElementById(location.hash.slice(1));

    if (accountRow) {
      accountRow.focus();
      accountRow.scrollIntoView({
        block: "center",
      });
    }
  }, [currentData, location.hash]);

  return (
    <div className={styles.page} tabIndex={0}>
      <PageHeader
        title={t("personalFinance")}
        description={t("accountsSubtitle")}
        actions={<Button onClick={beginCreate}>{t("newAccount")}</Button>}
      />

      {loadError && (
        <p className={styles.error} role="alert">
          {loadError}
        </p>
      )}

      {actionError && (
        <p className={styles.error} role="alert">
          {actionError}
        </p>
      )}

      {summary && <AccountsSummary summary={summary} />}

      {formMode && <AccountFormDialog form={form} />}

      {loading ? (
        <LoadingPanel className={styles.empty} text={t("loadingAccounts")} />
      ) : loadError ? null : !hasAccounts(accountsByType) ? (
        <Card className={styles.empty}>
          <EmptyState
            compact
            description={t("noAccountsDescription")}
            icon="finance"
            title={t("noAccounts")}
          />
        </Card>
      ) : (
        <AccountsList accountsByType={accountsByType} form={form} />
      )}
    </div>
  );
}
