import { useMemo } from "react";

import { useI18n } from "../../../shared/useI18n.ts";
import { useAmountVisibility } from "../../../shared/hooks/useAmountVisibility.ts";
import { usePersonalFinanceRefresh } from "../../../shared/hooks/personalFinanceRefresh.ts";

import { pageSize } from "../transactionsPresentation.ts";
import { useTransactionFilters } from "./useTransactionFilters.ts";
import { useTransactionForm } from "./useTransactionForm.ts";
import { useTransactionsData } from "./useTransactionsData.ts";

export function useTransactions() {
  const { locale, t } = useI18n();
  const { amountsHidden } = useAmountVisibility();
  const { refreshKey, refresh } = usePersonalFinanceRefresh();

  const filters = useTransactionFilters();

  const form = useTransactionForm(filters.setOffset, refresh, t);

  const { data, loadError, loading } = useTransactionsData(
    refreshKey,
    filters.query,
    t,
  );

  const balanceSheetAccounts = (data?.accounts ?? []).filter(
    (account) => !account.is_archived,
  );

  const activeCategories = data?.categories ?? [];

  const accountsById = useMemo(
    () =>
      new Map((data?.accounts ?? []).map((account) => [account.id, account])),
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
    (category) => category.type === form.transactionKind.toUpperCase(),
  );

  const hasMore = (data?.transactions.length ?? 0) > pageSize;

  return {
    ...filters,
    ...form,
    data,
    loadError,
    loading,
    locale,
    t,
    amountsHidden,
    balanceSheetAccounts,
    activeCategories,
    accountsById,
    categoriesById,
    eligibleCategories,
    hasMore,
  };
}

export type TransactionsState = ReturnType<typeof useTransactions>;
