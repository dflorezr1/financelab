import { useMemo } from "react";
import { useI18n } from "../../../shared/useI18n.ts";
import { useAmountVisibility } from "../../../shared/hooks/useAmountVisibility.ts";
import { usePersonalFinanceRefresh } from "../../../shared/hooks/personalFinanceRefresh.ts";
import { pageSize } from "../transactionsPresentation.ts";
import { useTransactionFilters } from "./useTransactionFilters.ts";
import { useTransactionForm } from "./useTransactionForm.ts";
import { useTransactionsData } from "./useTransactionsData.ts";

export function useTransactions(workspaceId: string | null, canEdit: boolean) {
  const { locale, t } = useI18n();
  const { amountsHidden } = useAmountVisibility();
  const { refreshKey, refresh } = usePersonalFinanceRefresh();
  const filters = useTransactionFilters();
  const form = useTransactionForm(workspaceId, canEdit, filters.setOffset, refresh, t);
  const { data, loadError, loading } = useTransactionsData(workspaceId, refreshKey, filters.query, t);

  const activeAccounts = (data?.accounts ?? []).filter(
    (account) => !account.archived && account.account_subtype !== "opening_balance",
  );
  const balanceSheetAccounts = activeAccounts.filter(
    (account) =>
      account.account_type === "asset" || account.account_type === "liability",
  );
  const activeCategories = (data?.categories ?? []).filter(
    (category) => !category.archived,
  );
  const accountsById = useMemo(
    () => new Map((data?.accounts ?? []).map((account) => [account.id, account])),
    [data?.accounts],
  );
  const categoriesById = useMemo(
    () =>
      new Map(
        (data?.categories ?? []).map((category) => [category.id, category]),
      ),
    [data?.categories],
  );
  const eligibleCategories = activeCategories.filter(
    (category) => category.kind === form.transactionKind,
  );
  const hasMore = (data?.entries.length ?? 0) > pageSize;

  return {
    ...filters, ...form, data, loadError, loading, locale, t, amountsHidden, canEdit,
    balanceSheetAccounts, activeCategories, accountsById, categoriesById, eligibleCategories, hasMore,
  };
}

export type TransactionsState = ReturnType<typeof useTransactions>;
