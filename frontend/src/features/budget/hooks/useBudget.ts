import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useI18n } from "../../../shared/useI18n.ts";
import { useAmountVisibility } from "../../../shared/hooks/useAmountVisibility.ts";
import { usePersonalFinanceRefresh } from "../../../shared/hooks/personalFinanceRefresh.ts";
import { formatExactMoney } from "../../../shared/utils/accountPresentation.ts";
import { monthEnd, monthKey } from "../../../shared/utils/budgetPresentation.ts";
import {
  loadBudgetCategories,
  loadBudgetDashboard,
  loadMonthlyBudgets,
  removeMonthlyBudget,
  saveMonthlyBudget,
} from "../budgetsApi.ts";
import type {
  BudgetCategory,
  BudgetDashboardData,
  MonthlyBudgetOverview,
} from "../budgetsApi.ts";
import { normalizeBudgetInput } from "../budgetHelpers.ts";

type LoadedBudgetData = {
  key: string;
  overview: MonthlyBudgetOverview;
  categories: BudgetCategory[];
  dashboard: BudgetDashboardData;
};

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function useBudget(workspaceId: string | null) {
  const { locale, t } = useI18n();
  const { amountsHidden } = useAmountVisibility();
  const { refreshKey, refresh } = usePersonalFinanceRefresh();
  const [month, setMonth] = useState(() => monthKey(new Date()));
  const [loaded, setLoaded] = useState<LoadedBudgetData | null>(null);
  const [loadError, setLoadError] = useState<{ key: string; message: string } | null>(
    null,
  );
  const [editingCategory, setEditingCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const dataKey = `${workspaceId ?? ""}:${month}:${refreshKey}`;
  const data = loaded?.key === dataKey ? loaded : null;
  const error = loadError?.key === dataKey ? loadError.message : null;
  const loading = workspaceId !== null && data === null && error === null;

  useEffect(() => {
    if (!workspaceId) {
      return;
    }
    const controller = new AbortController();
    const rangeEnd = monthEnd(month);
    void Promise.all([
      loadMonthlyBudgets(workspaceId, month, controller.signal),
      loadBudgetCategories(workspaceId, controller.signal),
      loadBudgetDashboard(workspaceId, rangeEnd, controller.signal),
    ])
      .then(([overview, categories, dashboard]) => {
        setLoaded({
          key: dataKey,
          overview,
          categories: categories.filter(
            (category) =>
              !category.archived && category.kind === "expense",
          ),
          dashboard,
        });
        setLoadError(null);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError({
            key: dataKey,
            message: errorMessage(cause, t("budgetLoadFailed")),
          });
        }
      });
    return () => controller.abort();
  }, [dataKey, month, t, workspaceId]);

  useEffect(() => {
    if (!editingCategory) {
      return;
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && !saving) {
        if (confirmingDelete) {
          setConfirmingDelete(false);
        } else {
          setEditingCategory("");
        }
      }
    }
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [confirmingDelete, editingCategory, saving]);

  const money = useMemo(
    () =>
      (value: string) =>
        amountsHidden
          ? "••••"
          : formatExactMoney(
              value,
              data?.dashboard.currency_code ?? "EUR",
              locale,
              data?.dashboard.currency_minor_unit ?? 2,
            ),
    [
      amountsHidden,
      data?.dashboard.currency_code,
      data?.dashboard.currency_minor_unit,
      locale,
    ],
  );
  const cashFlow = data?.dashboard.monthly_cash_flow.find(
    (item) => item.month.slice(0, 7) === month.slice(0, 7),
  );
  const selectedBudget = data?.overview.items.find(
    (item) => item.category_id === editingCategory,
  );
  const availableCategories = data?.categories ?? [];
  const budgetItems = data?.overview.items ?? [];
  const hasBudget = budgetItems.length > 0;
  const hasUnbudgetedCategory = availableCategories.some(
    (category) =>
      !budgetItems.some((item) => item.category_id === category.id),
  );

  function openEditor(categoryId = "") {
    setEditingCategory(categoryId);
    setAmount(
      data?.overview.items.find((item) => item.category_id === categoryId)
        ?.amount ?? "",
    );
    setActionError(null);
    setConfirmingDelete(false);
  }

  function configureBudget() {
    const categoryId = hasBudget
      ? budgetItems[0]?.category_id
      : availableCategories.find(
          (category) =>
            !budgetItems.some((item) => item.category_id === category.id),
        )?.id;
    if (categoryId) {
      openEditor(categoryId);
    }
  }

  function addBudgetLimit() {
    const categoryId = availableCategories.find(
      (category) =>
        !budgetItems.some((item) => item.category_id === category.id),
    )?.id;
    if (categoryId) {
      openEditor(categoryId);
    }
  }

  async function submitBudget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId || !editingCategory) {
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
      const overview = await saveMonthlyBudget(
        workspaceId,
        editingCategory,
        month,
        normalized,
      );
      setLoaded((current) =>
        current?.key === dataKey ? { ...current, overview } : current,
      );
      setEditingCategory("");
      refresh();
    } catch (cause) {
      setActionError(errorMessage(cause, t("budgetActionFailed")));
    } finally {
      setSaving(false);
    }
  }

  async function deleteBudget() {
    if (!workspaceId || !editingCategory || saving) {
      return;
    }
    setSaving(true);
    setActionError(null);
    try {
      await removeMonthlyBudget(workspaceId, editingCategory, month);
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
    t, locale, month, setMonth, data, error, loading, cashFlow, money, amountsHidden,
    selectedBudget, availableCategories, hasBudget, hasUnbudgetedCategory,
    editingCategory, setEditingCategory, amount, setAmount, saving,
    confirmingDelete, setConfirmingDelete, actionError, setActionError,
    openEditor, configureBudget, addBudgetLimit, submitBudget, deleteBudget,
  };
}

export type BudgetState = ReturnType<typeof useBudget>;
