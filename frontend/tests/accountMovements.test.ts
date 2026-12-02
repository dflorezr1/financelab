import assert from "node:assert/strict";
import test from "node:test";

import {
  accountEffect,
  monthRange,
  shiftMonth,
  sumDecimals,
} from "../src/features/personalFinance/shared/presentation/accountMovements.ts";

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

import {
  decimalDifference,
  goldValue,
  safeMovementAmount,
} from "../src/features/personalFinance/shared/presentation/safePresentation.ts";

test("goldValue multiplies grams by price and rounds to cents", () => {
  assert.equal(goldValue("10,5", "60.125"), "631.31");
  assert.equal(goldValue("0", "60"), "0.00");
  assert.equal(goldValue("abc", "60"), null);
});

test("decimalDifference returns the signed change", () => {
  assert.equal(decimalDifference("100.00", "40.50"), "59.50000000");
  assert.equal(decimalDifference("10.00", "40.50"), "-30.50000000");
});

test("safeMovementAmount combines the vault account effects once", () => {
  const transferInsideVault = {
    reversal_of_id: null,
    postings: [
      { account_id: "cash", account_type: "asset", amount: "-20" },
      { account_id: "gold", account_type: "asset", amount: "20" },
      { account_id: "bank", account_type: "asset", amount: "0" },
    ],
  };
  assert.equal(
    safeMovementAmount(transferInsideVault, ["cash", "gold"]),
    "0.00000000",
  );
  assert.equal(
    safeMovementAmount(
      {
        reversal_of_id: null,
        postings: [
          { account_id: "cash", account_type: "asset", amount: "50" },
          { account_id: "bank", account_type: "asset", amount: "-50" },
        ],
      },
      ["cash", "gold"],
    ),
    "50.00000000",
  );
});
