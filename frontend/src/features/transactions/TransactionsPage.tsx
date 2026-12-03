import { useAuth } from "../auth/useAuth.ts";
import { EmptyState } from "../../shared/EmptyState.tsx";
import { PageHeader } from "../../shared/PageHeader.tsx";
import { canManageAccounts } from "../../shared/utils/accountPresentation.ts";
import { MoneySummary } from "../../shared/components/MoneySummary.tsx";
import { useTransactions } from "./hooks/useTransactions.ts";
import { TransactionForm } from "./components/TransactionForm.tsx";
import { TransactionFilters } from "./components/TransactionFilters.tsx";
import { TransactionList } from "./components/TransactionList.tsx";
import { TransactionPagination } from "./components/TransactionPagination.tsx";

export function TransactionsPage() {
  const { activeWorkspaceId, workspaces } = useAuth();
  const activeWorkspace = workspaces.find(
    (workspace) => workspace.id === activeWorkspaceId,
  );
  return (
    <TransactionsWorkspace
      canEdit={canManageAccounts(activeWorkspace?.role ?? null)}
      key={activeWorkspaceId ?? "no-workspace"}
      workspaceId={activeWorkspaceId}
    />
  );
}

function TransactionsWorkspace({
  canEdit,
  workspaceId,
}: {
  canEdit: boolean;
  workspaceId: string | null;
}) {
  const transactions = useTransactions(workspaceId, canEdit);
  const {
    t, locale, amountsHidden, formOpen, openTransactionForm, loadError, actionError, data,
  } = transactions;

  const pageHeader = (
    <PageHeader
      title={t("transactions")}
      description={t("transactionsSubtitle")}
      actions={
        canEdit && workspaceId ? (
          <button
            className="primary-button"
            onClick={openTransactionForm}
            type="button"
          >
            {t("newTransaction")}
          </button>
        ) : null
      }
    />
  );

  if (!workspaceId) {
    return (
      <div className="finance-page" tabIndex={0}>
        {pageHeader}
        <section className="surface finance-empty">
          <EmptyState
            compact
            description={t("noWorkspaceSelected")}
            icon="finance"
            title={t("selectWorkspace")}
          />
        </section>
      </div>
    );
  }

  return (
    <div className={`finance-page${formOpen ? " finance-page--form-open" : ""}`} tabIndex={0}>
      {pageHeader}
      {loadError && (
        <p className="form-error finance-alert" role="alert">
          {loadError}
        </p>
      )}
      {actionError && !formOpen && (
        <p className="form-error finance-alert" role="alert">
          {actionError}
        </p>
      )}
      {data && (
        <MoneySummary
          label={t("accountOverview")}
          items={([
            ["assets", data.summary.assets],
            ["liabilities", data.summary.liabilities],
            ["netWorth", data.summary.net_worth],
          ] as const).map(([key, value]) => ({ key, label: t(key), value }))}
          currencyCode={data.summary.currency_code}
          minorUnit={data.summary.currency_minor_unit}
          locale={locale}
          hidden={amountsHidden}
        />
      )}

      <TransactionForm {...transactions} />

      <TransactionFilters {...transactions} />

      <TransactionList {...transactions} />
      <TransactionPagination {...transactions} />
    </div>
  );
}
