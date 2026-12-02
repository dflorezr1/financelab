import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { clearApiSession } from "../src/features/auth/apiClient.ts";
import {
  formatMonth,
  formatPercent,
} from "../src/features/personalFinance/shared/presentation/budgetPresentation.ts";
import { removeMonthlyBudget } from "../src/features/personalFinance/budgets/budgetsApi.ts";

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
