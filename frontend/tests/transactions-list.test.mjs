import assert from "node:assert/strict";
import { test } from "node:test";

import { findElement, jsxRuntime, loadModule, stateHarness } from "./helpers.mjs";

const presentation = loadModule("../src/features/transactions/transactionsPresentation.ts", {});
const monthHelpers = loadModule("../src/shared/utils/budgetPresentation.ts", {});

test("search spans all months while retaining other filters", () => {
  const filters = {
    month: "2025-02-01", dateFrom: "2025-02-05", dateTo: "", accountId: "",
    categoryId: "", entryType: "transfer", search: "Comida_%", sort: "oldest",
  };
  const query = new URLSearchParams(presentation.buildEntriesQuery(filters));
  assert.equal(query.has("month"), false);
  assert.equal(query.get("date_from"), "2025-02-05");
  assert.equal(query.get("search"), "Comida_%");
  assert.equal(query.get("sort"), "oldest");
  assert.equal(query.get("transaction_type"), "TRANSFER");
  filters.search = "";
  filters.sort = "newest";
  const defaults = new URLSearchParams(presentation.buildEntriesQuery(filters));
  assert.equal(defaults.get("month"), "2025-02-01");
  assert.equal(defaults.has("search"), false);
  assert.equal(defaults.has("sort"), false);
  filters.search = "  ";
  const whitespace = new URLSearchParams(presentation.buildEntriesQuery(filters));
  assert.equal(whitespace.get("month"), "2025-02-01");
  assert.equal(whitespace.has("search"), false);
});

test("clearing a debounced search restores the selected month", async () => {
  const harness = stateHarness();
  const { useTransactionFilters } = loadModule(
    "../src/features/transactions/hooks/useTransactionFilters.ts",
    {
      react: harness.react,
      "../../../shared/utils/budgetPresentation.ts": monthHelpers,
      "../transactionsPresentation.ts": presentation,
    },
  );
  const render = () => harness.render(useTransactionFilters);
  let state = render();
  state.setMonth("2024-12-01");
  state.setDateFrom("2024-01-01");
  state.setSearchText("  cafe  ");
  render();
  await new Promise((resolve) => setTimeout(resolve, 300));
  state = render();
  let query = new URLSearchParams(state.query);
  assert.equal(state.isSearching, true);
  assert.equal(query.get("search"), "cafe");
  assert.equal(query.has("month"), false);
  assert.equal(query.get("date_from"), "2024-01-01");
  state.setSearchText("");
  render();
  await new Promise((resolve) => setTimeout(resolve, 300));
  state = render();
  query = new URLSearchParams(state.query);
  assert.equal(state.isSearching, false);
  assert.equal(query.get("month"), "2024-12-01");
  assert.equal(query.has("search"), false);
});

test("movements are grouped by day without changing their order", () => {
  const transactions = [
    { id: "1", date: "2025-02-02" },
    { id: "2", date: "2025-02-02" },
    { id: "3", date: "2025-01-31" },
  ];
  assert.deepEqual(presentation.groupTransactionsByDate(transactions), [
    { date: "2025-02-02", transactions: transactions.slice(0, 2) },
    { date: "2025-01-31", transactions: transactions.slice(2) },
  ]);
});

test("movement rows expose category and account and open the editor", () => {
  const Icon = () => null;
  const MoneyAmount = () => null;
  const { TransactionRow } = loadModule(
    "../src/features/transactions/components/TransactionRow.tsx",
    {
      "react/jsx-runtime": jsxRuntime,
      "../../../shared/Icons.tsx": { Icon },
      "../../../shared/components/MoneyAmount.tsx": { MoneyAmount },
      "../transactionsPresentation.ts": presentation,
      "./TransactionList.module.css": { default: {} },
    },
  );
  const transaction = {
    id: "1", type: "EXPENSE", description: "Mercado", amount: "12.5",
    source_account_id: "a", target_account_id: null, category_id: "c",
  };
  let edited;
  const props = {
    transaction, summary: { currency_code: "EUR" }, t: (key) => key,
    locale: "es", amountsHidden: false,
    accountsById: new Map([["a", { name: "Banco", currency: "EUR" }], ["b", { name: "Otra", currency: "EUR" }]]),
    categoriesById: new Map([["c", { name: "Comida" }]]),
    onEdit: (item) => { edited = item; },
  };
  let row = TransactionRow(props);
  assert.equal(row.type, "button");
  assert.ok(findElement(row, (item) => item.props?.children === "Comida · Banco"));
  row.props.onClick();
  assert.equal(edited, transaction);
  assert.equal(findElement(row, (item) => item.type === MoneyAmount).props.value, "-12.5");

  props.transaction = { ...transaction, type: "TRANSFER", target_account_id: "b", category_id: null };
  row = TransactionRow(props);
  assert.ok(findElement(row, (item) => item.props?.children === "Banco → Otra"));
  assert.equal(findElement(row, (item) => item.type === MoneyAmount).props.value, "12.5");
});

test("arrows navigate the selected month even without movements", () => {
  const component = () => null;
  const { TransactionFilters } = loadModule(
    "../src/features/transactions/components/TransactionFilters.tsx",
    {
      "react/jsx-runtime": jsxRuntime,
      "../../../shared/Icons.tsx": { Icon: component },
      "../../../shared/components/Card.tsx": { Card: component },
      "../../../shared/utils/budgetPresentation.ts": monthHelpers,
      "./TransactionFilters.module.css": { default: {} },
    },
  );
  const calls = [];
  const state = {
    t: (key) => key, filtersOpen: false, dateFrom: "", dateTo: "",
    accountFilter: "", categoryFilter: "", typeFilter: "", searchText: "",
    sort: "newest", locale: "es", data: null, activeCategories: [],
    month: "2025-01-01",
    setTypeFilter: (value) => calls.push(["type", value]),
    setSearchText: (value) => calls.push(["search", value]),
    setSort: (value) => calls.push(["sort", value]),
    setMonth: (updater) => calls.push(["month", updater(state.month)]),
  };
  const tree = TransactionFilters(state);
  findElement(tree, (item) => item.type === "button" &&
    item.props.children === "tabExpense").props.onClick();
  findElement(tree, (item) => item.type === "input" &&
    item.props.type === "search").props.onChange({ target: { value: "Cafe" } });
  findElement(tree, (item) => item.type === "select" &&
    item.props["aria-label"] === "sortTransactions").props.onChange({ target: { value: "oldest" } });
  findElement(tree, (item) => item.type === "button" &&
    item.props["aria-label"] === "previousMonth").props.onClick();
  findElement(tree, (item) => item.type === "button" &&
    item.props["aria-label"] === "nextMonth").props.onClick();
  assert.deepEqual(calls, [
    ["type", "expense"], ["search", "Cafe"], ["sort", "oldest"],
    ["month", "2024-12-01"], ["month", "2025-02-01"],
  ]);
  assert.equal(findElement(tree, (item) => item.props?.children === "categories"), undefined);
  state.isSearching = true;
  const searchTree = TransactionFilters(state);
  assert.ok(findElement(searchTree, (item) => item.props?.children === "allMonths"));
  assert.equal(findElement(searchTree, (item) => item.type === "button" &&
    item.props["aria-label"] === "previousMonth"), undefined);
});

test("all transaction pages are loaded across months, and page errors propagate", async () => {
  const calls = [];
  let fail = false;
  const { loadTransactions } = loadModule("../src/features/transactions/transactionsApi.ts", {
    "../auth/apiClient.ts": {
      apiRequest: async (url, options) => {
        const query = new URLSearchParams(url.split("?")[1]);
        calls.push([query.get("month"), query.get("search"), query.get("limit"), query.get("offset"), options.signal]);
        if (query.get("offset") === "200") {
          if (fail) throw new Error("failed page");
          return [{ id: "last" }];
        }
        return Array.from({ length: 200 }, (_, id) => ({ id: String(id) }));
      },
    },
    "../accounts/accountsApi.ts": {
      loadAccountOverview: async () => ({ accounts: [], summary: {} }),
    },
    "../categories/categoriesApi.ts": { loadCategories: async () => [] },
  });
  const signal = new AbortController().signal;
  const result = await loadTransactions("month=2025-02-01", signal);
  assert.equal(result.transactions.length, 201);
  assert.equal(result.transactions[200].id, "last");
  assert.deepEqual(calls, [
    ["2025-02-01", null, "200", "0", signal],
    ["2025-02-01", null, "200", "200", signal],
  ]);
  calls.length = 0;
  assert.equal((await loadTransactions("search=cafe", signal)).transactions.length, 201);
  assert.deepEqual(calls, [
    [null, "cafe", "200", "0", signal],
    [null, "cafe", "200", "200", signal],
  ]);
  fail = true;
  await assert.rejects(loadTransactions("month=2025-02-01", signal), /failed page/);
});

test("the list renders every movement returned for the selected month", () => {
  const harness = stateHarness();
  const component = () => null;
  const TransactionRow = () => null;
  const { TransactionList } = loadModule("../src/features/transactions/components/TransactionList.tsx", {
    "react/jsx-runtime": jsxRuntime,
    react: {
      ...harness.react,
      createElement: (type, props, ...children) => ({
        type,
        props: { ...props, children: children.length === 1 ? children[0] : children },
      }),
    },
    "../../../shared/EmptyState.tsx": { EmptyState: component },
    "../../../shared/components/Loading.tsx": { LoadingPanel: component },
    "../../../shared/components/Card.tsx": { Card: component },
    "../../../shared/utils/budgetPresentation.ts": monthHelpers,
    "../transactionsPresentation.ts": presentation,
    "../transactionsHelpers.ts": { localDate: () => "2025-02-01" },
    "./TransactionRow.tsx": { TransactionRow },
    "./TransactionEditorDialog.tsx": { TransactionEditorDialog: component },
    "./TransactionList.module.css": { default: {} },
  });
  const transactions = Array.from({ length: 201 }, (_, id) => ({
    id: String(id), date: "2025-02-01",
  }));
  const state = {
    loading: false, loadError: null, t: (key) => key, locale: "es",
    data: { transactions, summary: {} },
  };
  const tree = harness.render(() => TransactionList(state));
  const section = findElement(tree, (element) => element.type === "section");
  const rows = section.props.children.find(Array.isArray);
  assert.equal(rows.length, 201);
  assert.equal(rows[200].props.transaction.id, "200");
  state.isSearching = true;
  state.data.transactions = [
    { id: "1", date: "2025-02-02" },
    { id: "2", date: "2025-02-01" },
    { id: "3", date: "2024-02-01" },
  ];
  const results = harness.render(() => TransactionList(state));
  const firstSection = findElement(results, (element) => element.type === "section");
  assert.equal(firstSection.props.children[0].props.children, "febrero de 2025");
  const card = findElement(results, (element) => element.type === component &&
    element.props["aria-label"] === "transactions");
  assert.equal(card.props.children[1].props.children[0], false);
  assert.equal(card.props.children[2].props.children[0].props.children, "febrero de 2024");
});
