import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const server = await createServer({
  configFile: false,
  appType: "custom",
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, watch: { ignored: ["**"] } },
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
