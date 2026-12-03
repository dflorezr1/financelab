import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { clearApiSession } from "../src/features/auth/apiClient.ts";
import {
  formatMonth,
  formatPercent,
} from "../src/shared/utils/budgetPresentation.ts";
import {
  loadBudgetCategories,
  loadBudgetDashboard,
  loadMonthlyBudgets,
  removeMonthlyBudget,
  saveMonthlyBudget,
} from "../src/features/budget/budgetsApi.ts";
import { normalizeBudgetInput } from "../src/features/budget/budgetHelpers.ts";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  clearApiSession();
});

describe("monthly budget presentation", () => {
  it("shows only the month on the dashboard while retaining the year elsewhere", () => {
    assert.equal(formatMonth("2026-12-01", "es", false), "diciembre");
    assert.equal(formatMonth("2026-12-01", "en", false), "December");
    assert.equal(formatMonth("2026-12-01", "es"), "diciembre de 2026");
  });

  it("shows zero percent without a limit and preserves localized progress otherwise", () => {
    assert.equal(formatPercent(null, "es"), "0%");
    assert.equal(formatPercent(null, "en"), "0%");
    assert.equal(formatPercent("83.3", "es"), "83,3%");
    assert.equal(formatPercent("83.3", "en"), "83.3%");
  });

  it("validates positive budget amounts without rounding or losing precision", () => {
    assert.equal(normalizeBudgetInput(" 999999999999,99 "), "999999999999.99");
    assert.equal(normalizeBudgetInput("0.01"), "0.01");
    for (const invalid of ["0", "0,00", "01", "1.234", "1000000000000", "-1"]) {
      assert.equal(normalizeBudgetInput(invalid), null);
    }
  });
});

describe("monthly budget deletion", () => {
  it("deletes only the selected category and month with CSRF protection", async () => {
    const requests: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
    globalThis.fetch = async (input, init) => {
      requests.push({ input, init });
      return requests.length === 1
        ? new Response(JSON.stringify({ csrf_token: "test-token" }), { status: 200 })
        : new Response(null, { status: 204 });
    };

    await removeMonthlyBudget("workspace-1", "category-1", "2026-12-01");

    assert.equal(
      requests[1]?.input,
      "/api/v1/workspaces/workspace-1/budgets/category-1?month=2026-12-01",
    );
    assert.equal(requests[1]?.init?.method, "DELETE");
    assert.equal(new Headers(requests[1]?.init?.headers).get("X-CSRF-Token"), "test-token");
  });
});

describe("monthly budget loading", () => {
  it("preserves the overview consumed by home and the budget page", async () => {
    const overview = {
      month: "2026-12-01",
      amount: "123.45",
      spent: "102.87",
      remaining: "20.58",
      percent: "83.3",
      progress_width: "83.3",
      over_budget: false,
      items: [{ category_id: "category-1" }],
    };
    const requests: string[] = [];
    const signal = new AbortController().signal;
    globalThis.fetch = async (input, init) => {
      requests.push(String(input));
      assert.equal(init?.signal, signal);
      return new Response(JSON.stringify(
        requests.length === 1 ? overview : requests.length === 2 ? [] : { monthly_cash_flow: [] },
      ), { headers: { "Content-Type": "application/json" } });
    };

    const result = await loadMonthlyBudgets("workspace-1", "2026-12-01", signal);
    await loadBudgetCategories("workspace-1", signal);
    await loadBudgetDashboard("workspace-1", "2026-12-31", signal);
    assert.deepEqual(result, overview);
    assert.equal(formatPercent(result.percent, "es"), "83,3%");
    assert.deepEqual(requests, [
      "/api/v1/workspaces/workspace-1/budgets?month=2026-12-01",
      "/api/v1/workspaces/workspace-1/categories?limit=500&offset=0",
      "/api/v1/workspaces/workspace-1/dashboard?months=3&date_to=2026-12-31",
    ]);
  });
});

describe("monthly budget saving", () => {
  it("sends the exact amount for the selected category and month", async () => {
    const calls: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
    globalThis.fetch = async (input, init) => {
      calls.push({ input, init });
      return new Response(JSON.stringify(
        calls.length === 1 ? { csrf_token: "test-token" } : { items: [] },
      ), { headers: { "Content-Type": "application/json" } });
    };

    await saveMonthlyBudget("workspace-1", "category-1", "2026-12-01", "999999999999.99");
    assert.equal(calls[1]?.input, "/api/v1/workspaces/workspace-1/budgets/category-1?month=2026-12-01");
    assert.equal(calls[1]?.init?.method, "PUT");
    assert.deepEqual(JSON.parse(String(calls[1]?.init?.body)), { amount: "999999999999.99" });
    assert.equal(new Headers(calls[1]?.init?.headers).get("X-CSRF-Token"), "test-token");
  });
});
