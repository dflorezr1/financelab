import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../auth/useAuth.ts";
import { EmptyState } from "../../shared/EmptyState.tsx";
import { PageHeader } from "../../shared/PageHeader.tsx";
import { LoadingPanel } from "../../shared/components/Loading.tsx";
import { useI18n } from "../../shared/useI18n.ts";
import { usePersonalFinanceRefresh } from "../../shared/hooks/personalFinanceRefresh.ts";
import { canManageAccounts, hasAccounts } from "../../shared/utils/accountPresentation.ts";
import { AccountsList } from "./components/AccountsList.tsx";
import { AccountsSummary } from "./components/AccountsSummary.tsx";
import { AccountFormDialog } from "./components/AccountFormDialog.tsx";
import { useAccountsData } from "./hooks/useAccountsData.ts";
import { useAccountForm } from "./hooks/useAccountForm.ts";

export function AccountsPage() {
  const { activeWorkspaceId, workspaces } = useAuth();
  const { state } = useLocation();
  const activeWorkspace = workspaces.find(
    (workspace) => workspace.id === activeWorkspaceId,
  );
  const openNewAccount =
    typeof state === "object" &&
    state !== null &&
    "openNewAccount" in state &&
    state.openNewAccount === true;

  return (
    <AccountsWorkspace
      canEdit={canManageAccounts(activeWorkspace?.role ?? null)}
      key={activeWorkspaceId ?? "no-workspace"}
      openNewAccount={openNewAccount}
      workspaceId={activeWorkspaceId}
    />
  );
}

function AccountsWorkspace({ canEdit, openNewAccount, workspaceId }: {
  canEdit: boolean;
  openNewAccount: boolean;
  workspaceId: string | null;
}) {
  const location = useLocation();
  const { t } = useI18n();
  const { refreshKey, refresh } = usePersonalFinanceRefresh();
  const { currentData, summary, loadError, loading, accountsByType, balances } = useAccountsData(workspaceId, refreshKey);
  const form = useAccountForm(workspaceId, canEdit, openNewAccount, refresh);
  const { actionError, formMode, beginCreate } = form;

  useEffect(() => {
    if (!currentData || !location.hash) {
      return;
    }
    const accountRow = document.getElementById(location.hash.slice(1));
    if (accountRow) {
      accountRow.focus();
      accountRow.scrollIntoView({ block: "center" });
    }
  }, [currentData, location.hash]);

  return (
    <div className="accounts-page" tabIndex={0}>
      <PageHeader
        title={t("personalFinance")}
        description={t("accountsSubtitle")}
        actions={
          canEdit && workspaceId ? (
            <button className="primary-button" onClick={beginCreate} type="button">
              {t("newAccount")}
            </button>
          ) : null
        }
      />

      {!workspaceId ? (
        <section className="surface accounts-empty">
          <EmptyState
            compact
            description={t("noWorkspaceSelected")}
            icon="finance"
            title={t("selectWorkspace")}
          />
        </section>
      ) : (
        <>
          {loadError && (
            <p className="form-error accounts-alert" role="alert">
              {loadError}
            </p>
          )}
          {actionError && (
            <p className="form-error accounts-alert" role="alert">
              {actionError}
            </p>
          )}
          {summary && <AccountsSummary summary={summary} />}

          {formMode && <AccountFormDialog form={form} />}

          {loading ? (
            <LoadingPanel className="surface accounts-empty" text={t("loadingAccounts")} />
          ) : loadError ? null : !hasAccounts(accountsByType) ? (
            <section className="surface accounts-empty">
              <EmptyState
                compact
                description={t("noAccountsDescription")}
                icon="finance"
                title={t("noAccounts")}
              />
            </section>
          ) : (
            <AccountsList accountsByType={accountsByType} balances={balances} canEdit={canEdit} summary={summary} form={form} />
          )}
        </>
      )}
    </div>
  );
}
