import assert from "node:assert/strict";
import { test } from "node:test";

import { findElement, jsxRuntime, loadModule, stateHarness } from "./helpers.mjs";

function fakeWindow(t) {
  const previous = globalThis.window;
  const listeners = new Set();
  globalThis.window = {
    addEventListener: (_, listener) => listeners.add(listener),
    removeEventListener: (_, listener) => listeners.delete(listener),
  };
  t.after(() => {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  });
  return {
    escape: () => [...listeners].forEach((listener) => listener({ key: "Escape" })),
  };
}

test("the account history stays mounted under the new movement dialog", (t) => {
  const window = fakeWindow(t);
  const harness = stateHarness();
  const Button = () => null;
  const Dialog = () => null;
  const AccountMovementsList = () => null;
  const AccountTransactionForm = () => null;
  const component = () => null;
  const { AccountMovementsDialog } = loadModule(
    "../src/features/accounts/components/AccountMovementsDialog.tsx",
    {
      "react/jsx-runtime": jsxRuntime,
      react: harness.react,
      "../accountsApi.ts": {},
      "../../../shared/Icons.tsx": { Icon: component },
      "../../../shared/components/Button.tsx": { Button },
      "../../../shared/useI18n.ts": { useI18n: () => ({ locale: "es", t: (key) => key }) },
      "../../../shared/utils/accountMovements.ts": {},
      "../../../shared/components/BankLogo.tsx": { BankLogo: component },
      "../../../shared/components/Card.tsx": { Card: component },
      "../../../shared/components/Dialog.tsx": { Dialog },
      "../bankBrands.tsx": { findBankBrand: () => null },
      "./AccountMovementsList.tsx": { AccountMovementsList },
      "./AccountTransactionForm.tsx": { AccountTransactionForm },
      "../../transactions/components/TransactionEditorDialog.tsx": { TransactionEditorDialog: component },
      "../accountsPresentation.ts": {
        movementMoney: () => "0", movementTabs: [], movementTone: () => "",
      },
      "../hooks/useAccountMovements.ts": {
        useAccountMovements: () => ({ ready: true, visible: [], income: "0", expense: "0", net: "0" }),
      },
      "../../../shared/hooks/personalFinanceRefresh.ts": { usePersonalFinanceRefresh: () => ({ refresh() {} }) },
      "../../../shared/utils/budgetPresentation.ts": { formatMonth: () => "" },
      "./AccountMovementsDialog.module.css": { default: {} },
    },
  );
  let closedAccount = 0;
  let focused = 0;
  const props = {
    account: { id: "account", name: "Account", currency: "EUR", is_archived: false },
    balance: "0", hidden: false, editingAccount: false,
    onClose: () => { closedAccount++; }, onEdit() {},
  };
  const render = () => harness.render(() => AccountMovementsDialog(props));
  let tree = render();
  const trigger = findElement(tree, (element) => element.type === Button &&
    element.props.children === "newTransaction");
  trigger.props.onClick({ currentTarget: { focus: () => { focused++; } } });
  tree = render();
  assert.equal(tree.props.dismissDisabled, true);
  assert.ok(findElement(tree, (element) => element.type === AccountMovementsList));
  const popup = findElement(tree, (element) => element.type === AccountTransactionForm);
  assert.equal(popup.props.accountId, "account");
  window.escape();
  assert.equal(closedAccount, 0);
  popup.props.onClose();
  tree = render();
  assert.equal(focused, 1);
  assert.equal(tree.props.dismissDisabled, false);
  assert.ok(findElement(tree, (element) => element.type === AccountMovementsList));
  assert.equal(findElement(tree, (element) => element.type === AccountTransactionForm), undefined);
  assert.equal(closedAccount, 0);
});

test("the popup closes safely and remains open under the category dialog", (t) => {
  const window = fakeWindow(t);
  const harness = stateHarness();
  const Dialog = () => null;
  const TransactionForm = () => null;
  const CategoryManagerDialog = () => null;
  let closed = 0;
  const transaction = {
    closeForm: () => { closed++; }, saving: false, t: (key) => key,
    transactionKind: "expense", loadError: null,
  };
  const { AccountTransactionForm } = loadModule(
    "../src/features/accounts/components/AccountTransactionForm.tsx",
    {
      "react/jsx-runtime": jsxRuntime,
      react: harness.react,
      "../../../shared/components/Dialog.tsx": { Dialog },
      "../../categories/components/CategoryManagerDialog.tsx": { CategoryManagerDialog },
      "../../transactions/components/TransactionForm.tsx": { TransactionForm },
      "../../transactions/hooks/useTransactions.ts": { useTransactions: () => transaction },
      "./AccountMovementsDialog.module.css": { default: {} },
    },
  );
  const render = () => harness.render(() => AccountTransactionForm({ accountId: "account", onClose() {} }));
  let tree = render();
  let dialog = findElement(tree, (element) => element.type === Dialog);
  assert.equal(dialog.props.label, "newMovementTitle");
  assert.equal(dialog.props.dismissDisabled, false);
  const form = findElement(tree, (element) => element.type === TransactionForm);
  assert.equal(form.props.lockedAccount, true);
  assert.equal(form.props.closeLabel, "close");
  form.props.onNewCategory();
  tree = render();
  dialog = findElement(tree, (element) => element.type === Dialog);
  assert.equal(dialog.props.dismissDisabled, true);
  window.escape();
  assert.equal(closed, 0);
  findElement(tree, (element) => element.type === CategoryManagerDialog).props.onClose();
  transaction.saving = true;
  tree = render();
  assert.equal(findElement(tree, (element) => element.type === Dialog).props.dismissDisabled, true);
  window.escape();
  assert.equal(closed, 0);
  transaction.saving = false;
  tree = render();
  window.escape();
  assert.equal(closed, 1);
});

test("the account form close button uses the close label and is disabled while saving", () => {
  const Button = () => null;
  const component = () => null;
  const { TransactionForm } = loadModule(
    "../src/features/transactions/components/TransactionForm.tsx",
    {
      "react/jsx-runtime": jsxRuntime,
      "../../../shared/Icons.tsx": { Icon: component },
      "../../../shared/components/Button.tsx": { Button },
      "./TransactionTypeSelector.tsx": { TransactionTypeSelector: component },
      "./TransactionAmountField.tsx": { TransactionAmountField: component },
      "./TransactionForm.module.css": { default: {} },
    },
  );
  let closed = 0;
  const state = {
    formOpen: true, t: (key) => key, closeForm: () => { closed++; },
    transactionKind: "expense", sourceAccountId: "account",
    balanceSheetAccounts: [], eligibleCategories: [], saving: false,
    lockedAccount: true, closeLabel: "close",
  };
  let tree = TransactionForm(state);
  let close = findElement(tree, (element) => element.type === Button &&
    element.props.children === "close");
  assert.equal(close.props.autoFocus, true);
  assert.equal(close.props.disabled, false);
  close.props.onClick();
  assert.equal(closed, 1);
  state.saving = true;
  tree = TransactionForm(state);
  close = findElement(tree, (element) => element.type === Button &&
    element.props.children === "close");
  assert.equal(close.props.disabled, true);
});

test("saving consecutive transfers keeps the popup, accounts and date", async () => {
  const harness = stateHarness();
  let closed = 0;
  const sent = [];
  const { useTransactionForm } = loadModule(
    "../src/features/transactions/hooks/useTransactionForm.ts",
    {
      react: harness.react,
      "react-router-dom": {
        useLocation: () => ({ pathname: "/home", search: "" }),
        useNavigate: () => () => {},
      },
      "../transactionsApi.ts": { postTransaction: async (body) => sent.push(body) },
      "../transactionsHelpers.ts": {
        errorMessage: (error) => error.message,
        isMobileViewport: () => false,
        localDate: () => "2026-12-07",
      },
      "../transactionsPresentation.ts": { normalizeTransactionAmount: (value) => value },
    },
  );
  const render = () => harness.render(() =>
    useTransactionForm(() => {}, (key) => key, "account-a", () => { closed++; }));
  let form = render();
  form.selectTransactionKind("transfer");
  form = render();
  form.setDestinationAccountId("account-b");
  form.setEffectiveDate("2026-01-03");
  form.setAmount("12");
  form = render();
  await form.submitEntry({ preventDefault() {} });
  form = render();
  assert.equal(form.formOpen, true);
  assert.equal(form.transactionKind, "transfer");
  assert.equal(form.sourceAccountId, "account-a");
  assert.equal(form.destinationAccountId, "account-b");
  assert.equal(form.effectiveDate, "2026-01-03");
  assert.equal(form.amount, "");
  assert.equal(closed, 0);
  form.setAmount("5");
  form = render();
  await form.submitEntry({ preventDefault() {} });
  assert.deepEqual(sent.map((item) => [item.source_account_id, item.target_account_id, item.date]), [
    ["account-a", "account-b", "2026-01-03"],
    ["account-a", "account-b", "2026-01-03"],
  ]);
});
