import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";

import { useI18n } from "../../../shared/useI18n.ts";
import { useAmountVisibility } from "../../../shared/hooks/useAmountVisibility.ts";
import { usePersonalFinanceRefresh } from "../../../shared/hooks/personalFinanceRefresh.ts";
import { formatExactMoney } from "../../../shared/utils/accountPresentation.ts";
import { monthKey } from "../../../shared/utils/budgetPresentation.ts";

import {
  loadBudgetCategories,
  loadMonthlyBudgets,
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
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const [actionError, setActionError] = useState<string | null>(null);

  const dataKey = `${month}:${refreshKey}`;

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

  const unbudgetedCategory = availableCategories.find(
    (category) => !budgetItems.some((item) => item.category_id === category.id),
  );

  const hasUnbudgetedCategory = unbudgetedCategory !== undefined;

  function openEditor(categoryId = "") {
    if (saving || !data) {
      return;
    }

    setEditingCategory(categoryId);

    setAmount(
      budgetItems.find((item) => item.category_id === categoryId)?.amount ?? "",
    );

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

  async function submitBudget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!data || !editingCategory || saving) {
      return;
    }

    const normalized = normalizeBudgetInput(amount);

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
    hasUnbudgetedCategory,
    editingCategory,
    setEditingCategory,
    amount,
    setAmount,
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
