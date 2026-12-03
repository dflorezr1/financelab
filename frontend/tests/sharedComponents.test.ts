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
  for (const name of ["MoneyAmount", "MoneySummary", "ProgressBar", "Dialog", "Loading", "BankLogo"]) {
    components[name] = await server.ssrLoadModule(`/src/shared/components/${name}.tsx`);
  }
  components.TransactionRow = await server.ssrLoadModule("/src/features/transactions/components/TransactionRow.tsx");
});

describe("shared visual components", () => {
  it("preserves exact amounts, privacy and summary markup", () => {
    const MoneyAmount = components.MoneyAmount!.MoneyAmount;
    const MoneySummary = components.MoneySummary!.MoneySummary;
    const moneyProps = { value: "-123456789012.345", currencyCode: "EUR", locale: "es", minorUnit: 2 };
    assert.equal(renderToStaticMarkup(createElement(MoneyAmount, moneyProps)), "-123.456.789.012,35 €");
    assert.equal(renderToStaticMarkup(createElement(MoneyAmount, { ...moneyProps, hidden: true, value: "invalid" })), "••••");
    assert.equal(
      renderToStaticMarkup(createElement(MoneySummary, {
        label: "Resumen",
        items: [{ key: "a", label: "Activo", value: "1.25" }],
        currencyCode: "EUR", locale: "es", minorUnit: 2, hidden: true,
      })),
      '<section aria-label="Resumen" class="accounts-summary"><article class="surface accounts-summary__card"><p>Activo</p><strong>••••</strong></article></section>',
    );
  });

  it("preserves progress semantics and element type", () => {
    const ProgressBar = components.ProgressBar!.ProgressBar;
    assert.equal(renderToStaticMarkup(createElement(ProgressBar, {
      as: "span", label: "Progreso", value: "83.3", valueText: "83,3%",
      className: "track", fillClassName: "fill",
    })), '<span aria-label="Progreso" aria-valuemax="100" aria-valuemin="0" aria-valuenow="83.3" aria-valuetext="83,3%" class="track" role="progressbar"><span class="fill" style="width:83.3%"></span></span>');
    assert.equal(renderToStaticMarkup(createElement(ProgressBar, {
      as: "div", label: "Presupuesto", value: "100",
      className: "track", fillClassName: "fill",
    })), '<div aria-label="Presupuesto" aria-valuemax="100" aria-valuemin="0" aria-valuenow="100" class="track" role="progressbar"><span class="fill" style="width:100%"></span></div>');
  });

  it("dismisses only backdrop clicks when dismissal is enabled", () => {
    const Dialog = components.Dialog!.Dialog;
    let closes = 0;
    const props = {
      label: "Editar", className: "dialog", backdropClassName: "backdrop",
      onClose: () => { closes += 1; }, children: "Contenido",
    };
    assert.equal(renderToStaticMarkup(createElement(Dialog, props)), '<div class="backdrop"><section aria-label="Editar" aria-modal="true" class="dialog" role="dialog">Contenido</section></div>');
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
    assert.equal(renderToStaticMarkup(createElement(LoadingMessage, { className: "message", text: "Cargando" })), '<p class="message" aria-live="polite">Cargando</p>');
    assert.equal(renderToStaticMarkup(createElement(LoadingPanel, { className: "panel", text: "Cargando" })), '<section aria-live="polite" class="panel"><p>Cargando</p></section>');
    assert.equal(renderToStaticMarkup(createElement(BankLogo, {
      brand: { mark: "BBVA", background: "#004481", color: "#ffffff" },
    })), '<span aria-hidden="true" class="bank-logo" data-long="true" style="background:#004481;color:#ffffff">BBVA</span>');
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
    assert.match(expense, /finance-entry__amount--expense">-€12\.34/);
    assert.match(expense, /finance-entry__reverse/);
    const transfer = renderToStaticMarkup(createElement(TransactionRow, {
      ...props, canEdit: false,
      entry: { ...entry, postings: [{ ...entry.postings[0], account_type: "asset", amount: "-12.34" }] },
    }));
    assert.match(transfer, /finance-entry__amount--transfer">€12\.34/);
    assert.doesNotMatch(transfer, /finance-entry__reverse/);
    const reversal = renderToStaticMarkup(createElement(TransactionRow, {
      ...props, amountsHidden: true, entry: { ...entry, reversal_of_id: "original" },
    }));
    assert.match(reversal, /finance-entry__amount--transfer">••••/);
    assert.match(reversal, /finance-entry__badge">reversal/);
    assert.doesNotMatch(reversal, /12\.34|finance-entry__reverse/);
  });
});
