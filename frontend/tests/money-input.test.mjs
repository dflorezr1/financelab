import assert from "node:assert/strict";
import { test } from "node:test";
import { findElement, jsxRuntime, loadModule, stateHarness } from "./helpers.mjs";

import {
  formatExactMoney,
  formatInputAmount,
} from "../src/shared/utils/accountPresentation.ts";

for (const editAmount of [false, true]) {
  test(`saving a budget ${editAmount ? "changes" : "preserves"} its exact amount`, async () => {
    const harness = stateHarness();
    const sent = [];
    const item = { id: "budget", category_id: "category", amount: "12.345678" };
    const translate = (key) => key;
    const { useBudget } = loadModule("../src/features/budget/hooks/useBudget.ts", {
      react: harness.react,
      "../../../shared/useI18n.ts": { useI18n: () => ({ locale: "es", t: translate }) },
      "../../../shared/hooks/useAmountVisibility.ts": { useAmountVisibility: () => ({ amountsHidden: false }) },
      "../../../shared/hooks/personalFinanceRefresh.ts": { usePersonalFinanceRefresh: () => ({ refreshKey: 0, refresh() {} }) },
      "../../../shared/utils/accountPresentation.ts": { formatExactMoney, formatInputAmount },
      "../../../shared/utils/budgetPresentation.ts": { monthKey: () => "2026-01" },
      "../../auth/apiClient.ts": { ApiError: class ApiError extends Error {} },
      "../budgetsApi.ts": {
        loadMonthlyBudgets: async () => ({ overview: { items: [item] }, currency: "EUR", cashFlow: {} }),
        loadBudgetCategories: async () => [{ id: "category", type: "EXPENSE" }],
        saveMonthlyBudget: async (...args) => sent.push(args),
      },
      "../budgetHelpers.ts": { normalizeBudgetInput: (value) => value.replace(",", ".") },
    });
    const render = () => harness.render(() => useBudget());
    render();
    await new Promise((resolve) => setImmediate(resolve));
    let form = render();
    form.openEditor("category");
    form = render();
    assert.equal(form.amount, "12,35");
    if (editAmount) {
      form.setAmount("9,87");
      form = render();
    }
    await form.submitBudget({ preventDefault() {} });
    assert.equal(sent[0][2], editAmount ? "9.87" : "12.345678");
  });
}

test("amounts are rounded exactly for display without floating-point loss", () => {
  assert.equal(formatInputAmount("12.345678", "es"), "12,35");
  assert.equal(formatInputAmount("0.00499999", "en"), "0.00");
  assert.equal(formatInputAmount("9999999999999999.995", "en"), "10000000000000000.00");
  assert.equal(formatInputAmount("-12.345", "es"), "-12,35");
  assert.equal(formatExactMoney("12.345678", "EUR", "es", 2), "12,35 €");
});

test("the input rejects a third decimal and informs the user", () => {
  const { MoneyInput } = loadModule("../src/shared/components/MoneyInput.tsx", {
    "react/jsx-runtime": jsxRuntime,
    "../useI18n.ts": { useI18n: () => ({ t: () => "Two decimals maximum" }) },
  });
  let accepted = null;
  const input = MoneyInput({ value: "12,34", onValueChange: (value) => { accepted = value; } });
  const messages = [];
  let reported = false;
  input.props.onChange({
    currentTarget: {
      value: "12,345",
      setCustomValidity: (message) => messages.push(message),
      reportValidity: () => { reported = true; },
    },
  });
  assert.equal(accepted, null);
  assert.deepEqual(messages, ["Two decimals maximum", ""]);
  assert.equal(reported, true);
  input.props.onChange({ currentTarget: { value: "12.34" } });
  assert.equal(accepted, "12.34");
});

for (const editAmount of [false, true]) {
  test(`editing a movement ${editAmount ? "changes" : "preserves"} its exact amount`, async () => {
    const harness = stateHarness();
    const MoneyInput = () => null;
    const sent = [];
    const component = () => null;
    const { TransactionEditorDialog } = loadModule(
      "../src/features/transactions/components/TransactionEditorDialog.tsx",
      {
        "react/jsx-runtime": jsxRuntime,
        react: harness.react,
        "../../categories/categoriesApi.ts": { loadCategories: async () => [] },
        "../../accounts/bankBrands.tsx": { findBankBrand: () => null },
        "../../../shared/components/BankLogo.tsx": { BankLogo: component },
        "../../../shared/Icons.tsx": { Icon: component },
        "../../../shared/components/Button.tsx": { Button: component },
        "../../../shared/components/Dialog.tsx": { Dialog: component },
        "../../../shared/components/MoneyInput.tsx": { MoneyInput },
        "../../../shared/hooks/personalFinanceRefresh.ts": { usePersonalFinanceRefresh: () => ({ refresh() {} }) },
        "../../../shared/useI18n.ts": { useI18n: () => ({ locale: "es", t: (key) => key }) },
        "../../../shared/utils/accountPresentation.ts": { formatInputAmount },
        "../transactionsApi.ts": { updateTransaction: async (id, body) => sent.push({ id, body }) },
        "../transactionsHelpers.ts": { errorMessage: (error) => error.message },
        "../transactionsPresentation.ts": { normalizeTransactionAmount: (value) => value.trim().replace(",", ".") },
        "./TransactionEditorDialog.module.css": { default: {} },
      },
    );
    const transaction = { id: "movement", type: editAmount ? "TRANSFER" : "EXPENSE", amount: "12.345678", category_id: null, description: "old", date: "2026-01-01" };
    const accounts = [{ id: "b", name: "Savings" }, { id: "a", name: "Checking" }];
    const render = () => harness.render(() => TransactionEditorDialog({
      transaction: { ...transaction, source_account_id: "a", target_account_id: editAmount ? "b" : null },
      accounts,
      onClose() {},
    }));
    let tree = render();
    await new Promise((resolve) => setImmediate(resolve));
    tree = render();
    const details = findElement(tree, (element) => element.type === "dl");
    if (transaction.type === "TRANSFER") {
      assert.deepEqual(details.props.children.map((row) =>
        [
          findElement(row, (element) => element.type === "dt").props.children,
          findElement(row, (element) => element.type === "strong").props.children,
        ]
      ), [["fromAccount", "Checking"], ["toAccount", "Savings"]]);
    } else {
      assert.equal(details, undefined);
    }
    const amountInput = findElement(tree, (element) => element.type === MoneyInput);
    assert.equal(amountInput.props.value, "12,35");
    if (editAmount) amountInput.props.onValueChange("9,87");
    findElement(tree, (element) => element.type === "input" && element.props.maxLength === 1000)
      .props.onChange({ target: { value: "new" } });
    tree = render();
    findElement(tree, (element) => element.type === "form").props.onSubmit({ preventDefault() {} });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(sent[0].body.amount, editAmount ? "9.87" : "12.345678");
    assert.equal(sent[0].body.description, "new");
  });
}

for (const editAmount of [false, true]) {
  test(`saving a goal ${editAmount ? "changes" : "preserves"} its exact amount`, async () => {
    const harness = stateHarness();
    const sent = [];
    const goal = { id: "goal", target_amount: "12.345678" };
    const { useDashboardGoal } = loadModule("../src/features/home/hooks/useDashboardGoal.ts", {
      react: harness.react,
      "../../../shared/utils/accountPresentation.ts": { formatInputAmount },
      "../homeApi.ts": {
        loadGoals: async () => [{ id: "goal", name: "Goal", target_date: null }],
        updateGoal: async (id, body) => sent.push({ id, body }),
      },
      "../goalPresentation.ts": { normalizeGoalTarget: (value) => value.replace(",", ".") },
    });
    const render = () => harness.render(() => useDashboardGoal(goal, () => {}, (key) => key, "es"));
    let form = render();
    form.openGoalEditor();
    form = render();
    assert.equal(form.goalAmount, "12,35");
    if (editAmount) {
      form.setGoalAmount("9,87");
      form = render();
    }
    await form.submitGoal({ preventDefault() {} });
    assert.equal(sent[0].body.target_amount, editAmount ? "9.87" : "12.345678");
  });
}
