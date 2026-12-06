import assert from "node:assert/strict";
import { test } from "node:test";

import { adjacentMonth } from "../src/shared/utils/budgetPresentation.ts";
import { findElement, jsxRuntime, loadModule, stateHarness } from "./helpers.mjs";

const tick = () => new Promise((resolve) => setImmediate(resolve));
const translate = (key) => key;

function budgetHarness(budgets, copyPreviousBudget = async () => {}) {
  const harness = stateHarness();
  const requested = [];
  let refreshes = 0;
  const { useBudget } = loadModule("../src/features/budget/hooks/useBudget.ts", {
    react: harness.react,
    "../../../shared/useI18n.ts": { useI18n: () => ({ locale: "es", t: translate }) },
    "../../../shared/hooks/useAmountVisibility.ts": { useAmountVisibility: () => ({ amountsHidden: false }) },
    "../../../shared/hooks/personalFinanceRefresh.ts": {
      usePersonalFinanceRefresh: () => ({ refreshKey: 0, refresh: () => { refreshes++; } }),
    },
    "../../../shared/utils/accountPresentation.ts": {},
    "../../../shared/utils/budgetPresentation.ts": { monthKey: () => "2025-01-01", adjacentMonth },
    "../../auth/apiClient.ts": { ApiError: class ApiError extends Error {} },
    "../budgetsApi.ts": {
      loadMonthlyBudgets: async (month) => {
        requested.push(month);
        const items = budgets[month] ?? [];
        if (items instanceof Error) throw items;
        return { overview: { items }, currency: "EUR", cashFlow: {} };
      },
      loadBudgetCategories: async () => [],
      copyPreviousBudget,
    },
    "../budgetHelpers.ts": {},
  });
  return {
    render: () => harness.render(() => useBudget()),
    requested,
    refreshCount: () => refreshes,
  };
}

test("an empty month offers the previous month, including zero-value limits", async () => {
  let finishCopy;
  const copied = [];
  const app = budgetHarness(
    { "2024-12-01": [{ amount: "0" }] },
    (month) => {
      copied.push(month);
      return new Promise((resolve) => { finishCopy = resolve; });
    },
  );
  app.render();
  await tick();
  let state = app.render();
  assert.equal(state.previousBudgetAvailable, false);
  await tick();
  state = app.render();
  assert.deepEqual(app.requested, ["2025-01-01", "2024-12-01"]);
  assert.equal(state.previousBudgetAvailable, true);
  const pending = state.copyPrevious();
  state = app.render();
  assert.equal(state.saving, true);
  await state.copyPrevious();
  assert.deepEqual(copied, ["2025-01-01"]);
  finishCopy();
  await pending;
  assert.equal(app.refreshCount(), 1);
});

test("a failed previous-month lookup can be retried", async () => {
  const budgets = { "2024-12-01": new Error("Previous month unavailable") };
  const app = budgetHarness(budgets);
  app.render();
  await tick();
  app.render();
  await tick();
  let state = app.render();
  assert.equal(state.previousBudgetError, "Previous month unavailable");
  assert.equal(state.previousBudgetAvailable, false);
  budgets["2024-12-01"] = [{ amount: "20" }];
  state.retryPreviousBudget();
  app.render();
  await tick();
  state = app.render();
  assert.equal(state.previousBudgetError, null);
  assert.equal(state.previousBudgetAvailable, true);
});

test("copy is unavailable if the preceding month is empty or this month has limits", async () => {
  for (const budgets of [{}, { "2025-01-01": [{ amount: "10" }] }]) {
    const app = budgetHarness(budgets);
    app.render();
    await tick();
    let state = app.render();
    await tick();
    state = app.render();
    assert.equal(state.previousBudgetAvailable, false);
    if (state.hasBudget) assert.deepEqual(app.requested, ["2025-01-01"]);
  }
});

test("copy failures are shown and do not refresh as though they succeeded", async () => {
  const app = budgetHarness(
    { "2024-12-01": [{ amount: "15" }] },
    async () => { throw new Error("Copy failed"); },
  );
  app.render();
  await tick();
  app.render();
  await tick();
  let state = app.render();
  await state.copyPrevious();
  state = app.render();
  assert.equal(state.copyError, "Copy failed");
  assert.equal(app.refreshCount(), 0);
  state.setMonth("2025-02-01");
  state = app.render();
  assert.equal(state.copyError, null);
});

test("budget actions preserve copying, per-category editing and adding limits", () => {
  const Button = () => null;
  const component = () => null;
  const { BudgetCategories } = loadModule("../src/features/budget/components/BudgetCategories.tsx", {
    "react/jsx-runtime": jsxRuntime,
    "../../../shared/Icons.tsx": { Icon: component },
    "../../../shared/utils/budgetPresentation.ts": { formatPercent: (value) => value },
    "../../../shared/components/Card.tsx": { Card: component },
    "../../../shared/components/Button.tsx": { Button },
    "../../../shared/components/MoneyAmount.tsx": { MoneyAmount: component },
    "../../../shared/components/ProgressBar.tsx": { ProgressBar: component },
    "./BudgetCategories.module.css": { default: {} },
  });
  const state = {
    t: translate, data: { overview: { items: [] } }, hasBudget: false,
    availableCategories: [], previousBudgetAvailable: true, saving: false,
    configureBudget() {},
  };
  let tree = BudgetCategories({ state });
  assert.ok(findElement(tree, (element) => element.type === Button &&
    element.props.onClick === state.configureBudget));
  assert.ok(findElement(tree, (element) => element.type === Button &&
    element.props.children === "copyPreviousBudget"));
  state.previousBudgetAvailable = false;
  tree = BudgetCategories({ state });
  assert.equal(findElement(tree, (element) => element.type === Button &&
    element.props.children === "copyPreviousBudget"), undefined);
  let edited;
  let added = 0;
  state.hasBudget = true;
  state.hasUnbudgetedCategory = true;
  state.data.overview.items = [{
    id: "budget", category_id: "category", category_name: "Comida",
    amount: "20", spent: "5", percent: "25", progress_width: 25,
  }];
  state.openEditor = (id) => { edited = id; };
  state.addBudgetLimit = () => { added++; };
  tree = BudgetCategories({ state });
  assert.equal(findElement(tree, (element) => element.type === Button &&
    element.props.onClick === state.configureBudget), undefined);
  findElement(tree, (element) => element.type === "button" &&
    element.props["aria-label"] === "editBudgetFor Comida").props.onClick();
  assert.equal(edited, "category");
  const addButton = findElement(tree, (element) => element.type === Button &&
    element.props.onClick === state.addBudgetLimit);
  assert.equal(addButton.props.children[1], "addBudgetCategory");
  addButton.props.onClick();
  assert.equal(added, 1);
});

test("movement form replaces the recent list with the view button", () => {
  const Button = () => null;
  const TransactionForm = () => null;
  const TransactionList = () => null;
  const TransactionFilters = () => null;
  const component = () => null;
  let closed = 0;
  const state = {
    t: translate, formOpen: true, saving: false, closeForm: () => { closed++; },
  };
  const { TransactionsPage } = loadModule("../src/features/transactions/TransactionsPage.tsx", {
    "react/jsx-runtime": jsxRuntime,
    react: { useState: () => [null, () => {}] },
    "../../shared/Icons.tsx": { Icon: component },
    "../../shared/components/Button.tsx": { Button },
    "../categories/components/CategoryManagerDialog.tsx": { CategoryManagerDialog: component },
    "./hooks/useTransactions.ts": { useTransactions: () => state },
    "./components/TransactionForm.tsx": { TransactionForm },
    "./components/TransactionFilters.tsx": { TransactionFilters },
    "./components/TransactionList.tsx": { TransactionList },
    "./TransactionsPage.module.css": { default: {} },
  });
  let tree = TransactionsPage();
  assert.equal(findElement(tree, (element) => element.type === TransactionForm).props.showCloseButton, false);
  assert.equal(findElement(tree, (element) => element.type === TransactionList), undefined);
  const viewButton = findElement(tree, (element) => element.type === Button &&
    element.props.children === "viewMovements");
  viewButton.props.onClick();
  assert.equal(closed, 1);
  state.formOpen = false;
  tree = TransactionsPage();
  assert.ok(findElement(tree, (element) => element.type === TransactionList));
  assert.ok(findElement(tree, (element) => element.type === TransactionFilters));
  assert.equal(findElement(tree, (element) => element.type === Button &&
    element.props.children === "viewMovements"), undefined);
});
