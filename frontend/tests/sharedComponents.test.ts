import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const server = await createServer({
  configFile: false,
  appType: "custom",
  optimizeDeps: { noDiscovery: true },
  server: { hmr: false, middlewareMode: true, watch: { ignored: ["**"] } },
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
  components.GoalDialog = await server.ssrLoadModule("/src/features/home/components/GoalDialog.tsx");
  for (const name of ["NetWorthCard", "BudgetProgressCard", "AccountRow", "AccountsList"]) {
    components[name] = await server.ssrLoadModule(`/src/features/home/components/${name}.tsx`);
  }
  components.Router = await server.ssrLoadModule("react-router-dom");
});

describe("shared visual components", () => {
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
    assert.match(expense, /finance-entry__amount--expense"><span[^>]*>-€12\.34/);
    assert.match(expense, /finance-entry__reverse/);
    const transfer = renderToStaticMarkup(createElement(TransactionRow, {
      ...props, canEdit: false,
      entry: { ...entry, postings: [{ ...entry.postings[0], account_type: "asset", amount: "-12.34" }] },
    }));
    assert.match(transfer, /finance-entry__amount--transfer"><span[^>]*>€12\.34/);
    assert.doesNotMatch(transfer, /finance-entry__reverse/);
    const reversal = renderToStaticMarkup(createElement(TransactionRow, {
      ...props, amountsHidden: true, entry: { ...entry, reversal_of_id: "original" },
    }));
    assert.match(reversal, /finance-entry__amount--transfer">••••/);
    assert.match(reversal, /finance-entry__badge">reversal/);
    assert.doesNotMatch(reversal, /12\.34|finance-entry__reverse/);
  });
});
