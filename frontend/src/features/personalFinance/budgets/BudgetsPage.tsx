import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";

import { apiRequest } from "../../auth/apiClient.ts";
import { useAuth } from "../../auth/useAuth.ts";
import { Icon } from "../../../shared/Icons.tsx";
import { PageHeader } from "../../../shared/PageHeader.tsx";
import { useI18n } from "../../../shared/useI18n.ts";
import { useAmountVisibility } from "../shared/hooks/amountVisibility.tsx";
import {
  canManageAccounts,
  formatExactMoney,
} from "../shared/presentation/accountPresentation.ts";
import {
  adjacentMonth,
  formatMonth,
  formatPercent,
  monthEnd,
  monthKey,
} from "../shared/presentation/budgetPresentation.ts";
import {
  loadMonthlyBudgets,
  removeMonthlyBudget,
  saveMonthlyBudget,
} from "./budgetsApi.ts";
import type {
  BudgetCategory,
  MonthlyBudgetOverview,
} from "./budgetsApi.ts";
import { usePersonalFinanceRefresh } from "../shared/hooks/personalFinanceRefresh.ts";

type DashboardData = {
  currency_code: string;
  currency_minor_unit: number;
  monthly_cash_flow: {
    month: string;
    income: string;
    expenses: string;
    savings: string;
    savings_rate: string | null;
  }[];
};

type LoadedBudgetData = {
  key: string;
  overview: MonthlyBudgetOverview;
  categories: BudgetCategory[];
  dashboard: DashboardData;
};

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function normalizeBudgetInput(value: string): string | null {
  const normalized = value.trim().replace(",", ".");
  if (!/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(normalized)) {
    return null;
  }
  const digits = normalized.replace(".", "");
  return /^0+$/.test(digits) ? null : normalized;
}

export function BudgetsPage() {
  const { activeWorkspaceId, workspaces } = useAuth();
  const activeWorkspace = workspaces.find(
    (workspace) => workspace.id === activeWorkspaceId,
  );
  return (
    <BudgetsWorkspace
      canEdit={canManageAccounts(activeWorkspace?.role ?? null)}
      key={activeWorkspaceId ?? "no-workspace"}
      workspaceId={activeWorkspaceId}
    />
  );
}

function BudgetsWorkspace({
  canEdit,
  workspaceId,
}: {
  canEdit: boolean;
  workspaceId: string | null;
}) {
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
      apiRequest<BudgetCategory[]>(
        `/workspaces/${workspaceId}/categories?limit=500&offset=0`,
        { signal: controller.signal },
      ),
      apiRequest<DashboardData>(
        `/workspaces/${workspaceId}/dashboard?months=3&date_to=${rangeEnd}`,
        { signal: controller.signal },
      ),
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

  const monthControls = (
    <div aria-label={t("budgetMonth")} className="budget-month-controls">
      <button
        aria-label={t("previousMonth")}
        className="icon-button budget-month-controls__previous"
        onClick={() => setMonth((value) => adjacentMonth(value, -1))}
        type="button"
      >
        <Icon name="chevron" />
      </button>
      <strong>{formatMonth(month, locale)}</strong>
      <button
        aria-label={t("nextMonth")}
        className="icon-button"
        onClick={() => setMonth((value) => adjacentMonth(value, 1))}
        type="button"
      >
        <Icon name="chevron" />
      </button>
    </div>
  );

  return (
    <div className="finance-page budget-page" tabIndex={0}>
      <PageHeader
        actions={monthControls}
        description={t("budgetSubtitle")}
        title={t("budget")}
      />
      {!workspaceId ? (
        <p className="dashboard-message">{t("noWorkspaceSelected")}</p>
      ) : error ? (
        <p className="dashboard-message dashboard-message--error" role="alert">
          {error}
        </p>
      ) : loading ? (
        <p aria-live="polite" className="dashboard-message">
          {t("budgetLoading")}
        </p>
      ) : data ? (
        <>
          <section aria-label={t("monthlyBalance")} className="budget-balance">
            <div className="budget-balance__primary">
              <span>{t("monthlyBalance")}</span>
              <strong>
                {money(cashFlow?.savings ?? "0")}
              </strong>
            </div>
            <div className="budget-balance__details">
              <p className="budget-balance__income">
                <span>{t("monthlyIncome")}</span>
                <strong>{money(cashFlow?.income ?? "0")}</strong>
              </p>
              <p className="budget-balance__expense">
                <span>{t("monthlyExpenses")}</span>
                <strong>{money(cashFlow?.expenses ?? "0")}</strong>
              </p>
            </div>
          </section>

          {hasBudget && (
            <section
              aria-labelledby="budget-summary-title"
              className={`budget-summary${data.overview.over_budget ? " budget-summary--over" : Number(data.overview.percent) >= 80 ? " budget-summary--warning" : ""}`}
            >
              <div className="budget-summary__heading">
                <h2 id="budget-summary-title">{t("monthlyBudget")}</h2>
                <strong>{money(data.overview.amount)}</strong>
              </div>
              <div className="budget-summary__meta">
                <span>
                  {t("budgetSpent").replace(
                    "{amount}",
                    money(data.overview.spent),
                  )}
                </span>
                <strong>{formatPercent(data.overview.percent, locale)}</strong>
              </div>
              <div
                aria-label={t("budgetProgress")}
                aria-valuemax={100}
                aria-valuemin={0}
                aria-valuenow={Number(data.overview.progress_width)}
                className="budget-progress"
                role="progressbar"
              >
                <span
                  className="budget-progress__fill"
                  style={{ width: `${data.overview.progress_width}%` }}
                />
              </div>
              <p className="budget-summary__remaining">
                <strong>{money(data.overview.remaining)}</strong>{" "}
                {t("available")}
              </p>
            </section>
          )}

          <section aria-labelledby="budget-categories-title" className="budget-categories">
            <div className="budget-categories__heading">
              <h2 id="budget-categories-title">{t("categoryBudgets")}</h2>
              {canEdit && (
                <div className="budget-categories__actions">
                  <button
                    aria-label={t(hasBudget ? "editBudgetLimits" : "configureBudget")}
                    className="budget-add-button"
                    disabled={!hasBudget && !availableCategories.length}
                    onClick={configureBudget}
                    type="button"
                  >
                    <Icon name={hasBudget ? "edit" : "plus"} />
                    <span>
                      {t(hasBudget ? "editBudgetLimits" : "configureBudget")}
                    </span>
                  </button>
                  {hasBudget && hasUnbudgetedCategory && (
                    <button
                      aria-label={t("addBudgetLimit")}
                      className="budget-add-more-button"
                      onClick={addBudgetLimit}
                      type="button"
                    >
                      <Icon name="plus" />
                    </button>
                  )}
                </div>
              )}
            </div>
            {!hasBudget ? (
              <div className="budget-empty-state">
                <p className="budget-empty">{t("noBudgetLimits")}</p>
                {availableCategories.length === 0 && (
                  <p className="budget-empty__hint">
                    {t("noExpenseCategories")}
                  </p>
                )}
              </div>
            ) : (
              <div
                aria-label={t("categoryBudgets")}
                className="budget-category-list"
                role="region"
                tabIndex={0}
              >
                {data.overview.items.map((item) => (
                  <article
                    className={`budget-category${item.over_budget || Number(item.percent) > 100 ? " budget-category--over" : Number(item.percent) >= 80 ? " budget-category--warning" : ""}`}
                    key={item.category_id}
                  >
                    <span className="budget-category__icon">
                      <Icon name="budget" />
                    </span>
                    <div className="budget-category__content">
                      <div className="budget-category__heading">
                        <strong>{item.category_name}</strong>
                        <span>
                          {money(item.spent)} / {money(item.amount)}
                        </span>
                      </div>
                      <div className="budget-category__detail">
                        <span
                          className="budget-category__track"
                          aria-hidden="true"
                        >
                          <span
                            style={{ width: `${item.progress_width}%` }}
                          />
                        </span>
                        <span>{formatPercent(item.percent, locale)}</span>
                      </div>
                    </div>
                    {canEdit && (
                      <button
                        aria-label={`${t("editBudgetFor")} ${item.category_name}`}
                        className="icon-button budget-category__edit"
                        onClick={() => openEditor(item.category_id)}
                        type="button"
                      >
                        <Icon name="edit" />
                      </button>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}

      {editingCategory && (
        <div
          className="budget-dialog-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setEditingCategory("");
            }
          }}
        >
          <section
            aria-labelledby="budget-dialog-title"
            aria-modal="true"
            className="budget-dialog"
            role="dialog"
          >
            <div className="budget-dialog__heading">
              <h2 id="budget-dialog-title">
                {t(
                  confirmingDelete
                    ? "deleteBudget"
                    : selectedBudget
                    ? "editBudgetLimits"
                    : hasBudget
                      ? "addBudgetLimit"
                      : "configureBudget",
                )}
              </h2>
              <button
                aria-label={t("cancel")}
                className="icon-button"
                disabled={saving}
                onClick={() => setEditingCategory("")}
                type="button"
              >
                <Icon name="close" />
              </button>
            </div>
            {confirmingDelete && selectedBudget ? (
              <div className="budget-dialog__confirmation">
                <p>
                  {t("deleteBudgetConfirm").replace(
                    "{category}",
                    selectedBudget.category_name,
                  )}
                </p>
                {actionError && (
                  <p className="form-error" role="alert">
                    {actionError}
                  </p>
                )}
                <div className="budget-dialog__actions">
                  <button
                    className="secondary-button"
                    disabled={saving}
                    onClick={() => {
                      setConfirmingDelete(false);
                      setActionError(null);
                    }}
                    type="button"
                  >
                    {t("cancel")}
                  </button>
                  <button
                    className="secondary-button budget-dialog__delete"
                    disabled={saving}
                    onClick={() => void deleteBudget()}
                    type="button"
                  >
                    {saving ? t("saving") : t("deleteBudget")}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={(event) => void submitBudget(event)}>
                <label className="accounts-form__field">
                  <span>{t("category")}</span>
                  <select
                    disabled={Boolean(selectedBudget)}
                    onChange={(event) => setEditingCategory(event.target.value)}
                    required
                    value={editingCategory}
                  >
                    {!selectedBudget && (
                      <option value="">{t("selectCategory")}</option>
                    )}
                    {availableCategories
                      .filter(
                        (category) =>
                          selectedBudget ||
                          !data?.overview.items.some(
                            (item) => item.category_id === category.id,
                          ),
                      )
                      .map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="accounts-form__field">
                  <span>{t("monthlyLimit")}</span>
                  <input
                    autoComplete="off"
                    autoFocus
                    inputMode="decimal"
                    onChange={(event) => setAmount(event.target.value)}
                    pattern="(?:0|[1-9][0-9]{0,11})(?:[.,][0-9]{1,2})?"
                    placeholder="0,00"
                    required
                    value={amount}
                  />
                </label>
                {actionError && (
                  <p className="form-error" role="alert">
                    {actionError}
                  </p>
                )}
                <div className="budget-dialog__actions">
                  {selectedBudget && (
                    <button
                      className="secondary-button budget-dialog__delete"
                      disabled={saving}
                      onClick={() => {
                        setActionError(null);
                        setConfirmingDelete(true);
                      }}
                      type="button"
                    >
                      {t("deleteBudget")}
                    </button>
                  )}
                  <button
                    className="secondary-button"
                    disabled={saving}
                    onClick={() => setEditingCategory("")}
                    type="button"
                  >
                    {t("cancel")}
                  </button>
                  <button
                    className="primary-button"
                    disabled={saving}
                    type="submit"
                  >
                    {saving ? t("saving") : t("save")}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
