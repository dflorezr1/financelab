import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  canManageAccounts,
  formatExactMoney,
  groupAccountsByType,
  hasAccounts,
} from "../src/features/personalFinance/accountPresentation.ts";
import type { AccountRecord } from "../src/features/personalFinance/accountPresentation.ts";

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

  it("grants edit controls only to workspace owners and editors", () => {
    assert.equal(canManageAccounts("OWNER"), true);
    assert.equal(canManageAccounts("EDITOR"), true);
    assert.equal(canManageAccounts("VIEWER"), false);
    assert.equal(canManageAccounts(null), false);
  });

  it("formats decimal strings without converting or rounding through Number", () => {
    assert.equal(
      formatExactMoney("123456789012345.12345678", "EUR", "en"),
      "EUR 123,456,789,012,345.12345678",
    );
    assert.equal(
      formatExactMoney("123456789012345.12345678", "EUR", "es"),
      "EUR 123.456.789.012.345,12345678",
    );
  });

  it("rejects malformed decimal strings from the API", () => {
    assert.throws(() => formatExactMoney("12.34.56", "EUR", "en"));
  });
});
