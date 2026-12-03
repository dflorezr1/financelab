import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  canManageAccounts,
  canRecordOpeningBalance,
  dashboardAccountRows,
  formatExactMoney,
  groupAccountsByType,
  hasAccounts,
} from "../src/shared/utils/accountPresentation.ts";
import type { AccountRecord } from "../src/shared/utils/accountPresentation.ts";

function account(
  id: string,
  type: AccountRecord["account_type"],
  subtype: AccountRecord["account_subtype"] = null,
): AccountRecord {
  return {
    id,
    workspace_id: "workspace-1",
    name: id,
    account_type: type,
    account_subtype: subtype,
    institution: null,
    currency_id: "currency-1",
    is_internal: false,
    archived: false,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  };
}

describe("account presentation", () => {
  it("groups visible accounts and excludes the backend-managed opening equity", () => {
    const groups = groupAccountsByType([
      account("checking", "asset", "checking"),
      account("loan", "liability", "loan"),
      account("opening", "equity", "opening_balance"),
    ]);

    assert.deepEqual(groups.asset.map(({ id }) => id), ["checking"]);
    assert.deepEqual(groups.liability.map(({ id }) => id), ["loan"]);
    assert.deepEqual(groups.equity, []);
    assert.equal(hasAccounts(groups), true);
    assert.equal(hasAccounts(groupAccountsByType([])), false);
  });

  it("shows non-internal, non-liability accounts with their backend balances", () => {
    const accounts = [
      account("checking", "asset", "checking"),
      account("salary", "income"),
      account("groceries", "expense"),
      account("equity", "equity"),
      { ...account("internal", "income"), is_internal: true },
      account("credit", "liability", "credit_card"),
      { ...account("archived", "asset"), archived: true },
      account("opening", "equity", "opening_balance"),
    ];

    const rows = dashboardAccountRows(accounts, [
      { account_id: "checking", balance: "125.50" },
      { account_id: "salary", balance: "2000" },
    ]);

    assert.deepEqual(
      rows.map(({ account: rowAccount }) => rowAccount.id),
      ["checking", "salary", "groceries", "equity", "archived"],
    );
    assert.deepEqual(
      rows.map(({ balance }) => balance),
      ["125.50", "2000", "0", "0", "0"],
    );
  });

  it("keeps historical cash and other asset accounts separate with their exact balances", () => {
    const accounts = [
      { ...account("cash", "asset", "cash"), institution: "Caja fuerte" },
      { ...account("other", "asset", "other"), institution: "Caja fuerte" },
    ];
    const rows = dashboardAccountRows(accounts, [
      { account_id: "cash", balance: "12.34567890" },
      { account_id: "other", balance: "100.25" },
    ]);

    assert.deepEqual(rows.map(({ account: item, balance }) => [item.id, balance]), [
      ["cash", "12.34567890"],
      ["other", "100.25"],
    ]);
  });

  it("grants edit controls only to workspace owners and editors", () => {
    assert.equal(canManageAccounts("OWNER"), true);
    assert.equal(canManageAccounts("EDITOR"), true);
    assert.equal(canManageAccounts("VIEWER"), false);
    assert.equal(canManageAccounts(null), false);
  });

  it("only offers opening balances for eligible, editable ledger accounts", () => {
    assert.equal(
      canRecordOpeningBalance(account("cash", "asset", "cash"), true, false),
      true,
    );
    assert.equal(
      canRecordOpeningBalance(account("loan", "liability", "loan"), true, true),
      false,
    );
    assert.equal(
      canRecordOpeningBalance(account("salary", "income"), true, false),
      false,
    );
    const archived = { ...account("archived", "asset"), archived: true };
    assert.equal(canRecordOpeningBalance(archived, true, false), false);
    assert.equal(
      canRecordOpeningBalance(account("cash", "asset", "cash"), false, false),
      false,
    );
  });

  it("formats decimal strings to currency precision without using Number", () => {
    assert.equal(
      formatExactMoney("123456789012345.12345678", "EUR", "en", 2),
      "€123,456,789,012,345.12",
    );
    assert.equal(
      formatExactMoney("123456789012345.12345678", "EUR", "es", 2),
      "123.456.789.012.345,12\u00a0€",
    );
    assert.equal(formatExactMoney("18200", "EUR", "es", 2), "18.200,00\u00a0€");
    assert.equal(formatExactMoney("18200", "EUR", "en", 2), "€18,200.00");
    assert.equal(formatExactMoney("12", "JPY", "en", 0), "¥12");
    assert.equal(formatExactMoney("12.3", "EUR", "es", 2), "12,30\u00a0€");
    assert.equal(formatExactMoney("1.235", "EUR", "en", 2), "€1.24");
    assert.equal(formatExactMoney("-1.235", "EUR", "en", 2), "-€1.24");
  });

  it("rejects malformed decimal strings from the API", () => {
    assert.throws(() => formatExactMoney("12.34.56", "EUR", "en"));
  });
});
