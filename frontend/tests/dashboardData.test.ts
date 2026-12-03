import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loadDashboardData } from "../src/shared/utils/dashboardData.ts";
import type { DashboardData } from "../src/shared/types/dashboard.ts";

describe("dashboard loading", () => {
  it("shares one dashboard request with home data and forwards cancellation", async () => {
    const signal = new AbortController().signal;
    const data = { date_to: "2026-03-31" } as DashboardData;
    let calls = 0;
    let resolveDashboard!: (value: DashboardData) => void;
    const dashboard = new Promise<DashboardData>((resolve) => {
      resolveDashboard = resolve;
    });
    const result = loadDashboardData(
      "workspace", 12, signal,
      (path, options) => {
        calls += 1;
        assert.equal(path, "/workspaces/workspace/dashboard?months=12");
        assert.equal(options.signal, signal);
        return dashboard;
      },
      async (workspace, request, extraSignal) => {
        assert.equal(workspace, "workspace");
        assert.equal(request, dashboard);
        assert.equal(extraSignal, signal);
        return (await request).date_to;
      },
    );
    assert.equal(calls, 1);
    resolveDashboard(data);
    assert.deepEqual(await result, { data, extra: "2026-03-31" });
  });

  it("loads evolution without home data and propagates failures", async () => {
    const signal = new AbortController().signal;
    const data = { date_to: "2026-03-31" } as DashboardData;
    const result = await loadDashboardData("workspace", 3, signal, async (path) => {
      assert.equal(path, "/workspaces/workspace/dashboard?months=3");
      return data;
    });
    assert.deepEqual(result, { data, extra: null });

    const error = new Error("dashboard failed");
    await assert.rejects(
      loadDashboardData("workspace", 3, signal, async () => {
        throw error;
      }),
      error,
    );
    await assert.rejects(
      loadDashboardData("workspace", 12, signal, async () => data, async () => {
        throw error;
      }),
      error,
    );
  });
});
