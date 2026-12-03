import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const server = await createServer({
  configFile: false,
  appType: "custom",
  optimizeDeps: { noDiscovery: true },
  server: { hmr: false, ws: false, middlewareMode: true, watch: { ignored: ["**"] } },
  ssr: {
    noExternal: ["react-router-dom", "react-router"],
    resolve: { conditions: ["module-sync", "node"] },
  },
});

after(async () => {
  await server.close();
});

const components: Record<string, Awaited<ReturnType<typeof server.ssrLoadModule>>> = {};
before(async () => {
  for (const name of ["MoneyAmount", "MoneySummary", "ProgressBar", "Dialog", "Loading", "BankLogo", "Button", "Card"]) {
    components[name] = await server.ssrLoadModule(`/src/shared/components/${name}.tsx`);
  }
  for (const name of ["EmptyState", "PageHeader"]) {
    components[name] = await server.ssrLoadModule(`/src/shared/${name}.tsx`);
  }
  components.TransactionRow = await server.ssrLoadModule("/src/features/transactions/components/TransactionRow.tsx");
  components.TransactionForm = await server.ssrLoadModule("/src/features/transactions/components/TransactionForm.tsx");
  components.TransactionTypeSelector = await server.ssrLoadModule("/src/features/transactions/components/TransactionTypeSelector.tsx");
  components.TransactionFilters = await server.ssrLoadModule("/src/features/transactions/components/TransactionFilters.tsx");
  components.TransactionPagination = await server.ssrLoadModule("/src/features/transactions/components/TransactionPagination.tsx");
  components.TransactionStyles = await server.ssrLoadModule("/src/features/transactions/components/TransactionList.module.css");
  components.GoalDialog = await server.ssrLoadModule("/src/features/home/components/GoalDialog.tsx");
  for (const name of ["NetWorthCard", "BudgetProgressCard", "AccountRow", "AccountsList"]) {
    components[name] = await server.ssrLoadModule(`/src/features/home/components/${name}.tsx`);
  }
  for (const name of ["AccountRow", "AccountsSummary", "AccountFormDialog", "AccountMovementsList"]) {
    components[`Management${name}`] = await server.ssrLoadModule(`/src/features/accounts/components/${name}.tsx`);
  }
  for (const name of ["BudgetBalance", "BudgetSummary", "BudgetCategories", "BudgetDialog", "BudgetMonthControls"]) {
    components[name] = await server.ssrLoadModule(`/src/features/budget/components/${name}.tsx`);
  }
  for (const name of ["CategoryForm", "CategoryList"]) {
    components[name] = await server.ssrLoadModule(`/src/features/categories/components/${name}.tsx`);
  }
  components.LoginPage = await server.ssrLoadModule("/src/features/auth/LoginPage.tsx");
  components.AuthContext = await server.ssrLoadModule("/src/features/auth/authContext.ts");
  for (const name of ["EvolutionCard", "EvolutionControls"]) {
    components[name] = await server.ssrLoadModule(`/src/features/evolution/components/${name}.tsx`);
  }
  components.BudgetSummaryStyles = await server.ssrLoadModule("/src/features/budget/components/BudgetSummary.module.css");
  components.BudgetCategoryStyles = await server.ssrLoadModule("/src/features/budget/components/BudgetCategories.module.css");
  components.AccountPresentation = await server.ssrLoadModule("/src/features/accounts/accountsPresentation.ts");
  components.I18n = await server.ssrLoadModule("/src/shared/i18nContext.ts");
  components.AmountVisibility = await server.ssrLoadModule("/src/shared/hooks/amountVisibility.tsx");
  components.UseAmountVisibility = await server.ssrLoadModule("/src/shared/hooks/useAmountVisibility.ts");
  components.Router = await server.ssrLoadModule("react-router-dom");
});

describe("shared visual components", () => {
  it("shares amount visibility with its provider and rejects missing providers", () => {
    const { AmountVisibilityProvider } = components.AmountVisibility!;
    const { useAmountVisibility } = components.UseAmountVisibility!;
    const Probe = () => createElement("span", null, useAmountVisibility().amountsHidden ? "hidden" : "visible");
    assert.equal(renderToStaticMarkup(createElement(AmountVisibilityProvider, null, createElement(Probe))), "<span>visible</span>");
    assert.throws(() => renderToStaticMarkup(createElement(Probe)), /Amount visibility must be used inside its provider/);
  });

  it("registers the evolution line chart, axes and tooltip", async () => {
    const echarts = await import("echarts/core");
    const { SVGRenderer } = await import("echarts/renderers");
    echarts.use([SVGRenderer]);
    const chart = echarts.init(null, undefined, { renderer: "svg", ssr: true, width: 400, height: 240 });
    try {
      chart.setOption({
        tooltip: { trigger: "axis" },
        xAxis: { type: "category", data: ["Jan", "Feb"] },
        yAxis: { type: "value" },
        series: [{ type: "line", data: [1, 2] }],
      });
      assert.deepEqual(chart.getOption().series[0].data, [1, 2]);
      assert.equal(chart.getOption().tooltip[0].trigger, "axis");
      assert.match(chart.renderToSVGString(), /<svg/);
    } finally {
      chart.dispose();
    }
  });

  it("preserves login fields, session notices and language controls", () => {
    const { LoginPage } = components.LoginPage!;
    const { AuthContext } = components.AuthContext!;
    const { I18nContext } = components.I18n!;
    const { MemoryRouter } = components.Router!;
    const render = (sessionExpired: boolean, sessionCheckFailed: boolean) => renderToStaticMarkup(
      createElement(MemoryRouter, null,
        createElement(I18nContext.Provider, {
          value: { locale: "es", t: (key: string) => key, setLocale: () => {} },
        }, createElement(AuthContext.Provider, {
          value: { login: () => {}, sessionExpired, sessionCheckFailed, clearSessionNotice: () => {} },
        }, createElement(LoginPage))),
      ),
    );
    const html = render(true, true);
    assert.match(html, /Finance<span[^>]*>Lab<\/span>/);
    assert.match(html, /<label for="login-email">email<\/label>/);
    assert.match(html, /<input(?=[^>]*id="login-email")(?=[^>]*type="email")(?=[^>]*maxLength="320")(?=[^>]*required="")(?=[^>]*autoComplete="username")/);
    assert.match(html, /<label for="login-password">password<\/label>/);
    assert.match(html, /<input(?=[^>]*id="login-password")(?=[^>]*type="password")(?=[^>]*maxLength="1024")(?=[^>]*required="")(?=[^>]*autoComplete="current-password")/);
    assert.match(html, /role="status">sessionExpired/);
    assert.match(html, /role="status">sessionCheckFailed/);
    assert.match(html, /aria-label="language"/);
    assert.match(html, /type="submit">signIn/);
    assert.doesNotMatch(render(false, false), /role="status">session/);
  });

  it("preserves category form validation, type selection and actions", () => {
    const { CategoryForm } = components.CategoryForm!;
    let selected = "";
    let closed = false;
    let submitted = false;
    const state = {
      t: (key: string) => key, formOpen: true,
      setFormOpen: (open: boolean) => { closed = !open; },
      name: "Food", setName: () => {}, kind: "expense",
      setKind: (kind: string) => { selected = kind; },
      saving: false, actionError: "Error", submitCategory: () => { submitted = true; },
    };
    const html = renderToStaticMarkup(createElement(CategoryForm, { state }));
    assert.match(html, /maxLength="120"[^>]*required=""/);
    assert.match(html, /<legend>categoryType<\/legend>/);
    assert.match(html, /aria-pressed="false"[^>]*type="button"/);
    assert.match(html, /aria-pressed="true"[^>]*type="button"/);
    assert.match(html, /role="alert">Error/);
    const form = CategoryForm({ state }).props.children;
    form[0].props.children[1].props.onClick();
    form[1].props.children[1].props.children[1].props.children[0].props.onClick();
    form[1].props.onSubmit({});
    assert.equal(closed, true);
    assert.equal(selected, "income");
    assert.equal(submitted, true);
    const saving = renderToStaticMarkup(createElement(CategoryForm, { state: { ...state, saving: true } }));
    assert.match(saving, /<button(?=[^>]*disabled="")(?=[^>]*type="submit")/);
    assert.equal(renderToStaticMarkup(createElement(CategoryForm, { state: { ...state, formOpen: false } })), "");
  });

  it("groups categories by type and retains loading and empty states", () => {
    const { CategoryList } = components.CategoryList!;
    const state = {
      t: (key: string) => key, loadError: null,
      visibleCategories: [
        { id: "1", name: "Food", kind: "expense" },
        { id: "2", name: "Salary", kind: "income" },
      ],
    };
    const html = renderToStaticMarkup(createElement(CategoryList, { state }));
    assert.match(html, /incomeCategories.*Salary.*expenseCategories.*Food/);
    const single = renderToStaticMarkup(createElement(CategoryList, {
      state: { ...state, visibleCategories: [state.visibleCategories[0]] },
    }));
    assert.match(single, /noCategoriesOfType/);
    const empty = renderToStaticMarkup(createElement(CategoryList, { state: { ...state, visibleCategories: [] } }));
    assert.match(empty, /noCategories/);
    const loading = renderToStaticMarkup(createElement(CategoryList, { state: { ...state, visibleCategories: null } }));
    assert.match(loading, /loadingCategories/);
    assert.equal(renderToStaticMarkup(createElement(CategoryList, { state: { ...state, loadError: "Error" } })), "");
  });

  it("keeps all evolution selections and their handlers", () => {
    const { EvolutionControls } = components.EvolutionControls!;
    let metric = "";
    let period = -1;
    const props = {
      t: (key: string) => key, evolutionMetric: "patrimony", period: 1,
      setEvolutionMetric: (value: string) => { metric = value; },
      setPeriod: (value: number) => { period = value; },
    };
    const controls = EvolutionControls(props);
    controls.props.children[0].props.children[2].props.onClick();
    controls.props.children[1].props.children[4].props.onClick();
    assert.equal(metric, "expenses");
    assert.equal(period, 0);
    const html = renderToStaticMarkup(createElement(EvolutionControls, props));
    assert.equal((html.match(/aria-pressed="true"/g) ?? []).length, 2);
    assert.equal((html.match(/aria-pressed="false"/g) ?? []).length, 7);
  });

  it("shows exact evolution values, private amounts and period change only for wealth", () => {
    const { EvolutionCard } = components.EvolutionCard!;
    const data = {
      currency_code: "EUR", currency_minor_unit: 2,
      net_worth_change: "-25.50", net_worth_change_rate: "-2.50",
    };
    const props = {
      t: (key: string) => key, evolutionMetric: "patrimony",
      evolutionValue: "123456789012.345", locale: "en", data, amountsHidden: false,
      money: (value: string) => value, evolutionDetails: [["assets", "100"], ["liabilities", "25"]],
      evolutionEndpoints: null, evolutionPoints: [{ amount: "0" }], evolutionOption: {},
    };
    const html = renderToStaticMarkup(createElement(EvolutionCard, props));
    assert.match(html, /€123,456,789,012\.35/);
    assert.match(html, /-€25\.50/);
    assert.match(html, /-2\.50%/);
    assert.match(html, /noDashboardActivity/);
    assert.match(html, /periodChange/);
    const hidden = renderToStaticMarkup(createElement(EvolutionCard, {
      ...props, amountsHidden: true, money: () => "••••",
      evolutionDetails: [["assets", "••••"], ["liabilities", "••••"]],
    }));
    assert.match(hidden, /••••/);
    assert.doesNotMatch(hidden, /123,456,789,012|25\.50/);
    const income = renderToStaticMarkup(createElement(EvolutionCard, { ...props, evolutionMetric: "income" }));
    assert.doesNotMatch(income, /periodChange|-2\.50%/);
  });

  const budgetItem = {
    category_id: "one", category_name: "Food", amount: "100.00", spent: "125.50",
    remaining: "-25.50", percent: "125.5", progress_width: "100", over_budget: true,
  };
  const budgetState = {
    t: (key: string) => key === "budgetSpent" ? "{amount} spent" : key,
    locale: "en", amountsHidden: false, hasBudget: true, hasUnbudgetedCategory: true,
    data: {
      dashboard: { currency_code: "EUR", currency_minor_unit: 2 },
      overview: { ...budgetItem, items: [budgetItem] },
    },
    cashFlow: { savings: "-25.50", income: "100.00", expenses: "125.50" },
    availableCategories: [{ id: "one", name: "Food" }, { id: "two", name: "Other" }],
    configureBudget: () => {}, addBudgetLimit: () => {}, openEditor: () => {},
  };

  it("shows over-budget progress and preserves exact amounts and privacy", () => {
    const { BudgetBalance } = components.BudgetBalance!;
    const { BudgetSummary } = components.BudgetSummary!;
    const { BudgetCategories } = components.BudgetCategories!;
    const summaryStyles = components.BudgetSummaryStyles!.default;
    const categoryStyles = components.BudgetCategoryStyles!.default;
    const render = (hidden: boolean) => [BudgetBalance, BudgetSummary, BudgetCategories]
      .map((Component) => renderToStaticMarkup(createElement(Component, {
        state: { ...budgetState, amountsHidden: hidden }, canEdit: true,
      }))).join("");
    const markup = render(false);
    assert.match(markup, /-€25\.50/);
    assert.match(markup, /€125\.50/);
    assert.match(markup, /aria-valuenow="100" aria-valuetext="125\.5%"/);
    assert.ok(markup.includes(summaryStyles.overFill));
    assert.ok(markup.includes(categoryStyles.overFill));
    assert.match(markup, /aria-label="editBudgetFor Food"/);
    const hidden = render(true);
    assert.match(hidden, /••••/);
    assert.doesNotMatch(hidden, /125\.50|100\.00|25\.50/);
    const noBudget = renderToStaticMarkup(createElement(BudgetCategories, {
      state: { ...budgetState, hasBudget: false, availableCategories: [] }, canEdit: true,
    }));
    assert.match(noBudget, /noBudgetLimits/);
    assert.match(noBudget, /noExpenseCategories/);
    assert.match(noBudget, /disabled=""/);
    const readOnly = renderToStaticMarkup(createElement(BudgetCategories, { state: budgetState, canEdit: false }));
    assert.doesNotMatch(readOnly, /editBudgetFor|editBudgetLimits|addBudgetLimit/);
  });

  it("retains budget month and editing actions", () => {
    const { BudgetMonthControls } = components.BudgetMonthControls!;
    const { BudgetCategories } = components.BudgetCategories!;
    const { BudgetDialog } = components.BudgetDialog!;
    let month = "2026-12-01";
    let edited = "";
    let configured = 0;
    let added = 0;
    const state = {
      ...budgetState, month, setMonth: (fn: (value: string) => string) => { month = fn(month); },
      openEditor: (id: string) => { edited = id; }, configureBudget: () => { configured += 1; },
      addBudgetLimit: () => { added += 1; },
    };
    const controls = BudgetMonthControls({ state });
    controls.props.children[0].props.onClick();
    assert.equal(month, "2026-11-01");
    controls.props.children[2].props.onClick();
    assert.equal(month, "2026-12-01");
    const categories = BudgetCategories({ state, canEdit: true });
    categories.props.children[1].props.children[0].props.children[2].props.onClick();
    categories.props.children[2].props.children[0].props.onClick();
    categories.props.children[2].props.children[1].props.onClick();
    assert.deepEqual([edited, configured, added], ["one", 1, 1]);
    const dialog = renderToStaticMarkup(createElement(BudgetDialog, { state: {
      ...state, editingCategory: "one", selectedBudget: budgetItem, saving: false,
      confirmingDelete: true, actionError: "Error", setEditingCategory: () => {},
      setConfirmingDelete: () => {}, setActionError: () => {}, deleteBudget: () => {},
    } }));
    assert.match(dialog, /deleteBudget/);
    assert.match(dialog, /role="alert">Error/);
    assert.match(dialog, /cancel/);
  });

  it("preserves exact amounts, privacy and summary markup", () => {
    const MoneyAmount = components.MoneyAmount!.MoneyAmount;
    const MoneySummary = components.MoneySummary!.MoneySummary;
    const moneyProps = { value: "-123456789012.345", currencyCode: "EUR", locale: "es", minorUnit: 2 };
    assert.match(renderToStaticMarkup(createElement(MoneyAmount, moneyProps)), /^<span class="[^"]+">-123\.456\.789\.012,35\u00a0€<\/span>$/);
    assert.match(renderToStaticMarkup(createElement(MoneyAmount, { ...moneyProps, hidden: true, value: "invalid" })), />••••<\/span>$/);
    const summary = renderToStaticMarkup(createElement(MoneySummary, {
      label: "Resumen",
      items: [{ key: "a", label: "Activo", value: "1.25" }],
      currencyCode: "EUR", locale: "es", minorUnit: 2, hidden: true,
    }));
    assert.match(summary, /<section aria-label="Resumen"/);
    assert.match(summary, /<article class="[^"]+">/);
    assert.match(summary, />Activo<\/p>/);
    assert.match(summary, /<strong[^>]*><span[^>]*>••••<\/span><\/strong>/);
    assert.doesNotMatch(summary, /1[.,]25/);
  });

  it("preserves progress semantics and element type", () => {
    const ProgressBar = components.ProgressBar!.ProgressBar;
    assert.match(renderToStaticMarkup(createElement(ProgressBar, {
      as: "span", label: "Progreso", value: "83.3", valueText: "83,3%",
      className: "track", fillClassName: "fill",
    })), /<span aria-label="Progreso" aria-valuemax="100" aria-valuemin="0" aria-valuenow="83.3" aria-valuetext="83,3%" class="[^"]*track" role="progressbar"><span class="[^"]*fill" style="width:83.3%"><\/span><\/span>/);
    assert.match(renderToStaticMarkup(createElement(ProgressBar, {
      as: "div", label: "Presupuesto", value: "100",
      className: "track", fillClassName: "fill",
    })), /<div aria-label="Presupuesto" aria-valuemax="100" aria-valuemin="0" aria-valuenow="100" class="[^"]*track" role="progressbar"><span class="[^"]*fill" style="width:100%"><\/span><\/div>/);
    assert.match(renderToStaticMarkup(createElement(ProgressBar, {
      as: "div", label: "Progreso", value: 0,
    })), /role="progressbar"><span class="[^"]+" style="width:0%"><\/span>/);
  });

  it("keeps the goal dialog cancel and submit actions wired", () => {
    const { GoalDialog } = components.GoalDialog!;
    let closed = 0;
    const submit = () => {};
    const dialog = GoalDialog({
      t: (key: string) => key,
      setGoalDialogOpen: (open: boolean) => { if (!open) closed += 1; },
      submitGoal: submit,
      setGoalAmount: () => {},
      goalAmount: "100",
      goalError: null,
    });
    dialog.props.onClose();
    const form = dialog.props.children[1];
    assert.equal(form.props.onSubmit, submit);
    const actions = form.props.children.at(-1);
    actions.props.children[0].props.onClick();
    assert.equal(actions.props.children[1].props.type, "submit");
    assert.equal(closed, 2);
  });

  it("keeps wealth visibility and goal editing in the integrated card", () => {
    const { NetWorthCard } = components.NetWorthCard!;
    let toggled = 0;
    let edited = 0;
    const props = {
      t: (key: string) => key,
      amountsHidden: true,
      toggleAmountsHidden: () => { toggled += 1; },
      money: () => "••••",
      data: { net_worth: "123.45" },
      homeSparkline: null,
      goalProgress: { progressWidth: 12.3, percentLabel: "12,3%" },
      goalTarget: "1000.00",
      goalNotice: "goalSaveFailed",
      openGoalEditor: () => { edited += 1; },
    };
    const card = NetWorthCard(props);
    card.props.children[0].props.children[1].props.onClick();
    const goal = card.props.children[2];
    goal.type(goal.props).props.children[0].props.onClick();
    assert.equal(toggled, 1);
    assert.equal(edited, 1);
    const html = renderToStaticMarkup(createElement(NetWorthCard, props));
    assert.match(html, /aria-pressed="true"/);
    assert.match(html, /aria-label="manageGoal"/);
    assert.match(html, /aria-valuenow="12.3" aria-valuetext="12,3%"/);
    assert.match(html, /role="status">goalSaveFailed/);
    assert.doesNotMatch(html, /123\.45|1000\.00/);
  });

  it("uses the budget's month and preserves over-budget, empty and hidden states", () => {
    const { BudgetProgressCard } = components.BudgetProgressCard!;
    const { MemoryRouter } = components.Router!;
    const props = {
      t: (key: string) => ({ budgetForMonth: "Budget for {month}", budgetSpent: "{amount} spent" }[key] ?? key),
      locale: "en",
      money: () => "••••",
      data: { date_to: "2026-11-30" },
      monthlyBudget: {
        month: "2026-12-01", amount: "100.00", spent: "125.00",
        percent: "125.0", progress_width: "100", over_budget: true, items: [{}],
      },
    };
    const render = (budget: typeof props.monthlyBudget | null) =>
      renderToStaticMarkup(createElement(MemoryRouter, null,
        createElement(BudgetProgressCard, { ...props, monthlyBudget: budget }),
      ));
    const over = render(props.monthlyBudget);
    assert.match(over, /href="\/budget"/);
    assert.match(over, /Budget for December/);
    assert.match(over, /125\.0%/);
    assert.match(over, /aria-valuenow="100"/);
    assert.match(over, /overFill/);
    assert.match(over, /•••• spent/);
    assert.doesNotMatch(over, /125\.00|100\.00/);
    assert.doesNotMatch(render({ ...props.monthlyBudget, over_budget: false }), /overFill/);
    assert.match(render({ ...props.monthlyBudget, items: [], over_budget: false }), /budgetNoLimit/);
    assert.match(render(null), /noBudgetLimits/);
  });

  it("keeps account rows private and opens the selected cash account", () => {
    const { AccountRow } = components.AccountRow!;
    let selected = "";
    const props = {
      t: (key: string) => key === "accountDetailsFor" ? "Details for {name}" : key,
      setSelectedAccountId: (id: string) => { selected = id; },
      amountsHidden: true,
      accountOverview: { summary: { currency_code: "EUR", currency_minor_unit: 2 } },
      locale: "es",
      account: { id: "cash", name: "Cash", institution: null, account_type: "asset", account_subtype: "cash" },
      balance: "123.45",
    };
    AccountRow(props).props.onClick();
    assert.equal(selected, "cash");
    const html = renderToStaticMarkup(createElement(AccountRow, props));
    assert.match(html, /aria-label="Details for Cash"/);
    assert.match(html, /••••/);
    assert.doesNotMatch(html, /123[.,]45/);
  });

  it("keeps the add-account route and real account rows in one list", () => {
    const { AccountsList } = components.AccountsList!;
    const { MemoryRouter } = components.Router!;
    const props = {
      t: (key: string) => key,
      accountRows: [
        { account: { id: "cash", name: "Cash", account_type: "asset", account_subtype: "cash" }, balance: "4.00" },
        { account: { id: "bank", name: "Bank", account_type: "asset", account_subtype: "bank" }, balance: "6.00" },
      ],
      accountOverview: { summary: { currency_code: "EUR", currency_minor_unit: 2 } },
      amountsHidden: true, locale: "en", selectedAccountId: null,
      setSelectedAccountId: () => {}, activeWorkspaceId: "workspace",
    };
    const section = AccountsList(props).props.children[0];
    assert.deepEqual(section.props.children[0].props.children[1].props.state, { openNewAccount: true });
    const markup = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(AccountsList, props)));
    assert.match(markup, /href="\/personal-finance\/accounts"/);
    assert.match(markup, /role="region"/);
    assert.match(markup, />Cash<\/strong>/);
    assert.match(markup, />Bank<\/strong>/);
    assert.equal((markup.match(/••••/g) ?? []).length, 2);
  });

  it("preserves account management actions, exact balances and archived accounts", () => {
    const { AccountRow } = components.ManagementAccountRow!;
    const { AccountsSummary } = components.ManagementAccountsSummary!;
    const { I18nContext } = components.I18n!;
    const { AmountVisibilityProvider } = components.AmountVisibility!;
    const account = { id: "gold", name: "Gold history", institution: "Sabadell", account_type: "asset", account_subtype: "other", archived: false };
    const form = { beginEdit: () => {}, beginOpeningBalance: () => {}, archiveAccount: () => {} };
    const summary = { assets: "123456789012.345", liabilities: "1", net_worth: "123456789011.345", currency_code: "EUR", currency_minor_unit: 2 };
    const render = (child: ReturnType<typeof createElement>) => renderToStaticMarkup(
      createElement(I18nContext.Provider, { value: { locale: "es", t: (key: string) => key, setLocale: () => {} } },
        createElement(AmountVisibilityProvider, null, child)),
    );
    const row = render(createElement(AccountRow, {
      account, accountBalance: { balance: summary.assets, has_opening_balance: false }, canEdit: true, summary, form,
    }));
    assert.match(row, /Gold history/);
    assert.match(row, /bank-logo/);
    assert.match(row, /123\.456\.789\.012,35/);
    assert.match(row, /openingBalance/);
    assert.match(row, />edit<\/button>/);
    assert.match(row, />archive<\/button>/);
    const archived = render(createElement(AccountRow, {
      account: { ...account, archived: true }, accountBalance: undefined, canEdit: true, summary, form,
    }));
    assert.match(archived, />archived<\/span>/);
    assert.doesNotMatch(archived, /accountActions/);
    const markup = render(createElement(AccountsSummary, { summary }));
    assert.match(markup, /aria-label="accountOverview"/);
    assert.match(markup, /123\.456\.789\.012,35/);
  });

  it("keeps account movement dates, signs and hidden amounts in the new list", () => {
    const { AccountMovementsList } = components.ManagementAccountMovementsList!;
    const { movementMoney } = components.AccountPresentation!;
    const { I18nContext } = components.I18n!;
    const visible = [{ entry: { id: "x", description: "Test", effective_date: "2026-12-01" }, kind: "expense", amount: "-12.34" }];
    const render = (hidden: boolean) => renderToStaticMarkup(createElement(I18nContext.Provider,
      { value: { locale: "en", t: (key: string) => key, setLocale: () => {} } },
      createElement(AccountMovementsList, {
        ready: true, visible, money: (value: string, signed = false) => movementMoney(value, signed, hidden, "EUR", "en", 2),
      }),
    ));
    assert.match(render(false), /-€12\.34/);
    assert.match(render(false), /dateTime="2026-12-01"/);
    assert.match(render(true), /••••/);
    assert.doesNotMatch(render(true), /12\.34/);
  });

  it("keeps account form modes, decimal validation and saving state", () => {
    const { AccountFormDialog } = components.ManagementAccountFormDialog!;
    const { I18nContext } = components.I18n!;
    const form = {
      formMode: { kind: "create" }, saving: false, resetForm: () => {}, submitForm: () => {},
      effectiveDate: "2026-12-01", setEffectiveDate: () => {}, amount: "12.34567890",
      setAmount: () => {}, name: "Account", setName: () => {}, institution: "",
      setInstitution: () => {}, actionError: null,
    };
    const render = (next: object) => renderToStaticMarkup(createElement(I18nContext.Provider,
      { value: { locale: "en", t: (key: string) => key, setLocale: () => {} } },
      createElement(AccountFormDialog, { form: { ...form, ...next } }),
    ));
    const create = render({});
    assert.match(create, /initialCapital/);
    assert.match(create, /12\.34567890/);
    assert.match(create, /aria-label="searchBank"/);
    const opening = render({ formMode: { kind: "opening" }, saving: true, actionError: "Error" });
    assert.match(opening, /type="date"/);
    assert.match(opening, /pattern="\(0\|\[1-9\]\[0-9\]\*\)\(\\\.\[0-9\]\{1,8\}\)\?"/);
    assert.match(opening, /role="alert">Error/);
    assert.match(opening, /<button(?=[^>]*disabled="")(?=[^>]*type="submit")/);
    assert.doesNotMatch(opening, /searchBank/);
  });

  it("dismisses only backdrop clicks when dismissal is enabled", () => {
    const Dialog = components.Dialog!.Dialog;
    let closes = 0;
    const props = {
      label: "Editar", className: "dialog", backdropClassName: "backdrop",
      onClose: () => { closes += 1; }, children: "Contenido",
    };
    assert.match(renderToStaticMarkup(createElement(Dialog, props)), /<div class="[^"]*backdrop"><section aria-label="Editar" aria-modal="true" class="[^"]*dialog" role="dialog">Contenido<\/section><\/div>/);
    const backdrop = {};
    Dialog(props).props.onClick({ target: {}, currentTarget: backdrop });
    Dialog({ ...props, dismissDisabled: true }).props.onClick({ target: backdrop, currentTarget: backdrop });
    assert.equal(closes, 0);
    Dialog(props).props.onClick({ target: backdrop, currentTarget: backdrop });
    assert.equal(closes, 1);
    assert.match(renderToStaticMarkup(createElement(Dialog, {
      ...props, label: undefined, labelledBy: "title",
    })), /aria-labelledby="title"/);
  });

  it("preserves loading and bank logo markup", () => {
    const { LoadingMessage, LoadingPanel } = components.Loading!;
    const { BankLogo } = components.BankLogo!;
    assert.match(renderToStaticMarkup(createElement(LoadingMessage, { className: "message", text: "Cargando" })), /<p class="[^"]*message" aria-live="polite">Cargando<\/p>/);
    assert.match(renderToStaticMarkup(createElement(LoadingPanel, { className: "panel", text: "Cargando" })), /<section aria-live="polite" class="[^"]*panel"><p class="[^"]+">Cargando<\/p><\/section>/);
    assert.match(renderToStaticMarkup(createElement(BankLogo, {
      brand: { mark: "BBVA", background: "#004481", color: "#ffffff" },
    })), /<span aria-hidden="true" class="[^"]*bank-logo" data-long="true" style="background:#004481;color:#ffffff">BBVA<\/span>/);
  });

  it("supports typed reusable actions and preserves empty state and header content", () => {
    const { Button } = components.Button!;
    const { Card } = components.Card!;
    const { EmptyState } = components.EmptyState!;
    const { PageHeader } = components.PageHeader!;
    const onClick = () => {};
    const button = Button({ variant: "secondary", disabled: true, onClick, children: "Cancelar" });
    assert.equal(button.props.type, "button");
    assert.equal(button.props.disabled, true);
    assert.equal(button.props.onClick, onClick);
    assert.notEqual(button.props.className, Button({ children: "Guardar", type: "submit" }).props.className);
    assert.match(renderToStaticMarkup(createElement(Card, { as: "article", "aria-label": "Resumen" }, "Contenido")), /<article aria-label="Resumen" class="[^"]+">Contenido<\/article>/);
    const empty = renderToStaticMarkup(createElement(EmptyState, { compact: true, icon: "finance", title: "Vacío", description: "Sin datos" }));
    assert.match(empty, />Vacío<\/h3>/);
    assert.match(empty, />Sin datos<\/p>/);
    const header = renderToStaticMarkup(createElement(PageHeader, { title: "Cuentas", description: "Tus cuentas", actions: createElement(Button, null, "Añadir") }));
    assert.match(header, />Cuentas<\/h1>/);
    assert.match(header, />Tus cuentas<\/p>/);
    assert.match(header, /type="button">Añadir<\/button>/);
  });

  it("preserves movement signs, reversals, permissions and privacy", () => {
    const TransactionRow = components.TransactionRow!.TransactionRow;
    const styles = components.TransactionStyles!.default;
    const entry = {
      id: "entry", description: "Test", effective_date: "2026-12-01",
      reversal_of_id: null, has_reversal: false, opening_account_id: null,
      postings: [{ id: "posting", account_id: "account", account_type: "expense", category_id: null, amount: "12.34" }],
    };
    const props = {
      entry,
      summary: { currency_code: "EUR", currency_minor_unit: 2 },
      t: (key: string) => key,
      locale: "en", amountsHidden: false, canEdit: true,
      openReversalForm: () => {}, accountsById: new Map(), categoriesById: new Map(),
    };
    const expense = renderToStaticMarkup(createElement(TransactionRow, props));
    assert.ok(expense.includes(`class="${styles.amount} ${styles.expense}"`));
    assert.match(expense, /<span[^>]*>-€12\.34/);
    assert.ok(expense.includes(styles.reverse));
    let reversed = "";
    const row = TransactionRow({ ...props, openReversalForm: (item: typeof entry) => { reversed = item.id; } });
    row.props.children[1].props.children[1].props.onClick();
    assert.equal(reversed, "entry");
    const transfer = renderToStaticMarkup(createElement(TransactionRow, {
      ...props, canEdit: false,
      entry: { ...entry, postings: [{ ...entry.postings[0], account_type: "asset", amount: "-12.34" }] },
    }));
    assert.ok(transfer.includes(`class="${styles.amount}"`));
    assert.match(transfer, /<span[^>]*>€12\.34/);
    assert.ok(!transfer.includes(styles.reverse));
    const reversal = renderToStaticMarkup(createElement(TransactionRow, {
      ...props, amountsHidden: true, entry: { ...entry, reversal_of_id: "original" },
    }));
    assert.ok(reversal.includes(`class="${styles.amount}">••••`));
    assert.ok(reversal.includes(`class="${styles.badge}">reversal`));
    assert.doesNotMatch(reversal, /12\.34/);
    assert.ok(!reversal.includes(styles.reverse));
  });

  it("preserves transaction form fields, validation, selection and reversal", () => {
    const { TransactionForm } = components.TransactionForm!;
    const { TransactionTypeSelector } = components.TransactionTypeSelector!;
    let selected = "";
    const props = {
      formOpen: true, reversalTarget: null, t: (key: string) => key,
      closeForm: () => {}, submitEntry: () => {}, transactionKind: "income",
      sourceAccountId: "a", setSourceAccountId: () => {}, setDestinationAccountId: () => {},
      balanceSheetAccounts: [{ id: "a", name: "First" }, { id: "b", name: "Second" }],
      destinationAccountId: "", categoryId: "", setCategoryId: () => {},
      eligibleCategories: [{ id: "c", name: "Category" }], description: "Test",
      setDescription: () => {}, effectiveDate: "2026-12-01", setEffectiveDate: () => {},
      actionError: "Error", data: {}, saving: false,
      selectTransactionKind: (kind: string) => { selected = kind; },
      locale: "es", setAmount: () => {}, amount: "12,34",
    };
    const income = renderToStaticMarkup(createElement(TransactionForm, props));
    assert.match(income, /aria-label="transactionType"/);
    assert.match(income, /aria-pressed="true"/);
    assert.match(income, /pattern="\(0\|\[1-9\]\[0-9\]\*\)\(\[\.,\]\[0-9\]\{1,8\}\)\?"/);
    assert.match(income, /aria-label="category"/);
    assert.match(income, /role="alert">Error/);
    const transfer = renderToStaticMarkup(createElement(TransactionForm, { ...props, transactionKind: "transfer" }));
    assert.match(transfer, /aria-label="fromAccount"/);
    assert.match(transfer, /aria-label="toAccount"/);
    assert.doesNotMatch(transfer, /aria-label="category"/);
    const disabled = renderToStaticMarkup(createElement(TransactionForm, {
      ...props, transactionKind: "transfer", balanceSheetAccounts: [props.balanceSheetAccounts[0]],
    }));
    assert.match(disabled, /<button(?=[^>]*disabled="")(?=[^>]*type="submit")/);
    const reversal = renderToStaticMarkup(createElement(TransactionForm, {
      ...props, reversalTarget: { id: "entry" },
    }));
    assert.match(reversal, />reverseTransaction<\/h1>/);
    assert.doesNotMatch(reversal, /aria-label="transactionType"|aria-label="category"|inputMode="decimal"/);
    const selector = TransactionTypeSelector(props).props.children;
    selector.props.children[2].props.onClick();
    assert.equal(selected, "transfer");
  });

  it("retains accessible transaction filters and their collapsed state", () => {
    const { TransactionFilters } = components.TransactionFilters!;
    const props = {
      t: (key: string) => key, filtersOpen: false, setFiltersOpen: () => {},
      setDateFrom: () => {}, setOffset: () => {}, dateFrom: "", setDateTo: () => {},
      dateTo: "", setAccountFilter: () => {}, accountFilter: "", data: null,
      setCategoryFilter: () => {}, categoryFilter: "", activeCategories: [],
      setTypeFilter: () => {}, typeFilter: "",
    };
    const collapsed = renderToStaticMarkup(createElement(TransactionFilters, props));
    assert.match(collapsed, /aria-expanded="false"/);
    assert.match(collapsed, /hidden=""/);
    const expanded = renderToStaticMarkup(createElement(TransactionFilters, { ...props, filtersOpen: true }));
    assert.match(expanded, /aria-expanded="true"/);
    assert.doesNotMatch(expanded, /hidden=""/);
    assert.match(expanded, />opening_balance<\/option>/);
  });

  it("keeps pagination controls and offsets available", () => {
    const { TransactionPagination } = components.TransactionPagination!;
    let offset = 25;
    const props = {
      data: { entries: [{}] }, t: (key: string) => key, offset,
      loading: false, hasMore: true,
      setOffset: (update: (current: number) => number) => { offset = update(offset); },
    };
    const nav = TransactionPagination(props).props.children;
    nav.props.children[0].props.onClick();
    assert.equal(offset, 0);
    nav.props.children[2].props.onClick();
    assert.equal(offset, 25);
    const first = TransactionPagination({ ...props, offset: 0, hasMore: false }).props.children;
    assert.equal(first.props.children[0].props.disabled, true);
    assert.equal(first.props.children[2].props.disabled, true);
  });
});
