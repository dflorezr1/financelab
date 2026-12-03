import { useAuth } from "../auth/useAuth.ts";
import { EmptyState } from "../../shared/EmptyState.tsx";
import { PageHeader } from "../../shared/PageHeader.tsx";
import { canManageAccounts } from "../../shared/utils/accountPresentation.ts";
import { MoneySummary } from "../../shared/components/MoneySummary.tsx";
import { Button } from "../../shared/components/Button.tsx";
import { Card } from "../../shared/components/Card.tsx";
import { useTransactions } from "./hooks/useTransactions.ts";
import { TransactionForm } from "./components/TransactionForm.tsx";
import { TransactionFilters } from "./components/TransactionFilters.tsx";
import { TransactionList } from "./components/TransactionList.tsx";
import { TransactionPagination } from "./components/TransactionPagination.tsx";
import styles from "./TransactionsPage.module.css";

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
          <Button onClick={openTransactionForm}>
            {t("newTransaction")}
          </Button>
        ) : null
      }
    />
  );

  if (!workspaceId) {
    return (
      <div className={styles.page} tabIndex={0}>
        {pageHeader}
        <Card className={styles.empty}>
          <EmptyState
            compact
            description={t("noWorkspaceSelected")}
            icon="finance"
            title={t("selectWorkspace")}
          />
        </Card>
      </div>
    );
  }

  return (
    <div className={styles.page} tabIndex={0}>
      {!formOpen && pageHeader}
      {loadError && (
        <p className={styles.error} role="alert">
          {loadError}
        </p>
      )}
      {actionError && !formOpen && (
        <p className={styles.error} role="alert">
          {actionError}
        </p>
      )}
      {!formOpen && data && (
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
