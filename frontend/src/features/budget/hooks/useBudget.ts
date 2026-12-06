import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";

import { useI18n } from "../../../shared/useI18n.ts";
import { useAmountVisibility } from "../../../shared/hooks/useAmountVisibility.ts";
import { usePersonalFinanceRefresh } from "../../../shared/hooks/personalFinanceRefresh.ts";
import { formatExactMoney, formatInputAmount } from "../../../shared/utils/accountPresentation.ts";
import { adjacentMonth, monthKey } from "../../../shared/utils/budgetPresentation.ts";
import { ApiError } from "../../auth/apiClient.ts";

import {
  loadBudgetCategories,
  loadMonthlyBudgets,
  copyPreviousBudget,
  removeMonthlyBudget,
  saveMonthlyBudget,
} from "../budgetsApi.ts";

import type {
  BudgetCategory,
  MonthlyBudgetOverview,
  MonthlyCashFlow,
} from "../budgetsApi.ts";

import { normalizeBudgetInput } from "../budgetHelpers.ts";

type LoadedBudgetData = {
  key: string;
  overview: MonthlyBudgetOverview;
  categories: BudgetCategory[];
  currency: string;
  cashFlow: MonthlyCashFlow;
};

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function useBudget() {
  const { locale, t } = useI18n();
  const { amountsHidden } = useAmountVisibility();
  const { refreshKey, refresh } = usePersonalFinanceRefresh();

  const [month, setMonth] = useState(() => monthKey(new Date()));

  const [loaded, setLoaded] = useState<LoadedBudgetData | null>(null);

  const [loadError, setLoadError] = useState<{
    key: string;
    message: string;
  } | null>(null);

  const [editingCategory, setEditingCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [amountEdited, setAmountEdited] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const [actionError, setActionError] = useState<string | null>(null);
  const [copyFailure, setCopyFailure] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const [previousRetry, setPreviousRetry] = useState(0);
  const [previousBudget, setPreviousBudget] = useState<{
    key: string;
    available: boolean;
    error: string | null;
  } | null>(null);

  const dataKey = `${month}:${refreshKey}`;
  const copyError = copyFailure?.key === dataKey ? copyFailure.message : null;

  const data = loaded?.key === dataKey ? loaded : null;

  const error = loadError?.key === dataKey ? loadError.message : null;

  const loading = data === null && error === null;

  useEffect(() => {
    const controller = new AbortController();

    void Promise.all([
      loadMonthlyBudgets(month, controller.signal),
      loadBudgetCategories(controller.signal),
    ])
      .then(([budget, categories]) => {
        if (controller.signal.aborted) {
          return;
        }

        setLoaded({
          key: dataKey,
          ...budget,
          categories: categories.filter(
            (category) => category.type === "EXPENSE",
          ),
        });

        setLoadError(null);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) {
          return;
        }

        setLoadError({
          key: dataKey,
          message: errorMessage(cause, t("budgetLoadFailed")),
        });
      });

    return () => controller.abort();
  }, [dataKey, month, t]);

  const currency = data?.currency ?? "EUR";

  const minorUnit =
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
    }).resolvedOptions().maximumFractionDigits ?? 2;

  const money = useMemo(
    () => (value: string) =>
      amountsHidden
        ? "••••"
        : formatExactMoney(value, currency, locale, minorUnit),
    [amountsHidden, currency, locale, minorUnit],
  );

  const cashFlow = data?.cashFlow;

  const availableCategories = data?.categories ?? [];

  const budgetItems = data?.overview.items ?? [];

  const selectedBudget = budgetItems.find(
    (item) => item.category_id === editingCategory,
  );

  const hasBudget = budgetItems.length > 0;
  const previousKey = `${dataKey}:${previousRetry}`;
  const previous = previousBudget?.key === previousKey ? previousBudget : null;

  useEffect(() => {
    if (!data || hasBudget) return;

    const controller = new AbortController();
    void loadMonthlyBudgets(adjacentMonth(month, -1), controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setPreviousBudget({
            key: previousKey,
            available: result.overview.items.length > 0,
            error: null,
          });
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setPreviousBudget({
            key: previousKey,
            available: false,
            error: errorMessage(cause, t("previousBudgetLoadFailed")),
          });
        }
      });

    return () => controller.abort();
  }, [data, hasBudget, month, previousKey, t]);

  const unbudgetedCategory = availableCategories.find(
    (category) => !budgetItems.some((item) => item.category_id === category.id),
  );

  const hasUnbudgetedCategory = unbudgetedCategory !== undefined;

  function openEditor(categoryId = "") {
    if (saving || !data) {
      return;
    }

    setEditingCategory(categoryId);

    const existing = budgetItems.find((item) => item.category_id === categoryId);
    setAmount(existing ? formatInputAmount(existing.amount, locale) : "");
    setAmountEdited(false);

    setActionError(null);
    setConfirmingDelete(false);
  }

  function configureBudget() {
    const categoryId = budgetItems[0]?.category_id ?? unbudgetedCategory?.id;

    if (categoryId) {
      openEditor(categoryId);
    }
  }

  function addBudgetLimit() {
    if (unbudgetedCategory) {
      openEditor(unbudgetedCategory.id);
    }
  }

  async function copyPrevious() {
    if (!data || hasBudget || !previous?.available || saving) return;
    setSaving(true);
    setCopyFailure(null);
    try {
      await copyPreviousBudget(month);
      refresh();
    } catch (cause) {
      setCopyFailure({
        key: dataKey,
        message:
          cause instanceof ApiError && cause.status === 409
            ? t("copyBudgetConflict")
            : errorMessage(cause, t("copyBudgetFailed")),
      });
    } finally {
      setSaving(false);
    }
  }

  async function submitBudget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!data || !editingCategory || saving) {
      return;
    }

    const normalized =
      selectedBudget && !amountEdited
        ? selectedBudget.amount
        : normalizeBudgetInput(amount);

    if (normalized === null) {
      setActionError(t("budgetAmountInvalid"));
      return;
    }

    setSaving(true);
    setActionError(null);

    try {
      await saveMonthlyBudget(
        editingCategory,
        month,
        normalized,
        selectedBudget?.id,
      );

      setEditingCategory("");
      setConfirmingDelete(false);
      refresh();
    } catch (cause) {
      setActionError(errorMessage(cause, t("budgetActionFailed")));
    } finally {
      setSaving(false);
    }
  }

  async function deleteBudget() {
    if (!data || !selectedBudget || saving) {
      return;
    }

    setSaving(true);
    setActionError(null);

    try {
      await removeMonthlyBudget(selectedBudget.id);

      setEditingCategory("");
      setConfirmingDelete(false);
      refresh();
    } catch (cause) {
      setActionError(errorMessage(cause, t("deleteBudgetFailed")));
    } finally {
      setSaving(false);
    }
  }

  return {
    t,
    locale,
    currency,
    minorUnit,
    month,
    setMonth,
    data,
    error,
    loading,
    cashFlow,
    money,
    amountsHidden,
    selectedBudget,
    availableCategories,
    hasBudget,
    previousBudgetAvailable: Boolean(previous?.available),
    previousBudgetError: previous?.error ?? null,
    retryPreviousBudget: () => setPreviousRetry((value) => value + 1),
    copyPrevious,
    copyError,
    hasUnbudgetedCategory,
    editingCategory,
    setEditingCategory,
    amount,
    setAmount: (value: string) => {
      setAmount(value);
      setAmountEdited(true);
    },
    saving,
    confirmingDelete,
    setConfirmingDelete,
    actionError,
    setActionError,
    openEditor,
    configureBudget,
    addBudgetLimit,
    submitBudget,
    deleteBudget,
  };
}

export type BudgetState = ReturnType<typeof useBudget>;
