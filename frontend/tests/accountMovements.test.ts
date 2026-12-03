import assert from "node:assert/strict";
import test from "node:test";

import {
  accountEffect,
  monthRange,
  shiftMonth,
  sumDecimals,
} from "../src/shared/utils/accountMovements.ts";
import { movementMoney } from "../src/features/accounts/accountsPresentation.ts";

test("monthRange and shiftMonth handle month boundaries", () => {
  assert.deepEqual(monthRange("2026-02"), { from: "2026-02-01", to: "2026-02-28" });
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
});

test("sumDecimals is exact", () => {
  assert.equal(sumDecimals(["0.1", "0.2", "-0.3"]), "0.00000000");
  assert.equal(sumDecimals(["1927.25", "-1631.41"]), "295.84000000");
});

test("accountEffect uses the account posting and flips liabilities", () => {
  const entry = {
    reversal_of_id: null,
    postings: [
      { account_id: "a", account_type: "asset", amount: "-5" },
      { account_id: "l", account_type: "liability", amount: "-5" },
    ],
  };
  assert.equal(accountEffect(entry, "a"), "-5");
  assert.equal(accountEffect(entry, "l"), "5");
});

test("movement amounts preserve currency precision, sign and privacy", () => {
  assert.equal(movementMoney("123456789012345.125", true, false, "EUR", "en", 2), "+€123,456,789,012,345.13");
  assert.equal(movementMoney("-1.235", true, false, "EUR", "en", 2), "-€1.24");
  assert.equal(movementMoney("0.000", true, false, "EUR", "en", 2), "€0.00");
  assert.equal(movementMoney("12", true, true, "EUR", "en", 2), "••••");
});
