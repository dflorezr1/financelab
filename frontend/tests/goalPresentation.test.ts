import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  calculateGoalProgress,
  normalizeGoalTarget,
} from "../src/features/personalFinance/dashboard/goalPresentation.ts";
import { currentMonthCashFlow } from "../src/features/personalFinance/dashboard/dashboardPresentation.ts";

describe("financial goal presentation", () => {
  it("normalizes positive EUR targets to two decimal places", () => {
    assert.equal(normalizeGoalTarget("0100.5"), "100.50");
    assert.equal(normalizeGoalTarget("2500,50"), "2500.50");
    assert.equal(normalizeGoalTarget("0"), null);
    assert.equal(normalizeGoalTarget("1.234"), null);
  });

  it("calculates remaining value and localized progress with decimal precision", () => {
    assert.deepEqual(
      calculateGoalProgress("12345.67", "100000.00", "es"),
      {
        remaining: "87654.33",
        percentLabel: "12,3%",
        progressWidth: 12.3,
      },
    );
  });

  it("clamps the progress bar and remaining amount when the goal is reached", () => {
    assert.deepEqual(
      calculateGoalProgress("100000.01", "100000.00", "en"),
      {
        remaining: "0.00",
        percentLabel: "100.0%",
        progressWidth: 100,
      },
    );
  });

  it("does not show progress for a negative net worth", () => {
    assert.deepEqual(
      calculateGoalProgress("-123.45", "100000.00", "es"),
      {
        remaining: "100123.45",
        percentLabel: "0,0%",
        progressWidth: 0,
      },
    );
  });
});

describe("dashboard monthly summary", () => {
  it("matches the current month when API dates include the day", () => {
    const months = [
      { month: "2026-11-01", income: "1000", expenses: "400", savings: "600" },
      { month: "2026-12-01", income: "1500", expenses: "500", savings: "1000" },
    ];

    assert.deepEqual(currentMonthCashFlow(months, "2026-12-01"), months[1]);
  });
});
