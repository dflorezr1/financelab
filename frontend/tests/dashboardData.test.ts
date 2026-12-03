import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loadDashboardData } from "../src/shared/utils/dashboardData.ts";
import type { DashboardData } from "../src/shared/types/dashboard.ts";
import * as echarts from "echarts/core";
import { LineChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import { chartTheme, metricColorToken } from "../src/features/evolution/evolutionConfig.ts";

describe("dashboard loading", () => {
  it("shares one dashboard request with home data and forwards cancellation", async () => {
    const signal = new AbortController().signal;
    const data = { date_to: "2026-03-31" } as DashboardData;
    let calls = 0;
    let resolveDashboard!: (value: DashboardData) => void;
    const dashboard = new Promise<DashboardData>((resolve) => {
      resolveDashboard = resolve;
    });

    describe("evolution chart styling", () => {
      it("applies metric colors without changing data, axis formatting or tooltips", () => {
        echarts.use([LineChart, GridComponent, TooltipComponent, SVGRenderer]);
        const chart = echarts.init(null, undefined, { renderer: "svg", ssr: true, width: 400, height: 240 });
        const formatter = () => "hidden";
        try {
          chart.setOption({
            tooltip: { trigger: "axis", formatter },
            xAxis: { type: "category", data: ["a", "b"] },
            yAxis: { type: "value", axisLabel: { formatter } },
            series: [{ type: "line", data: [1, 2], smooth: true }],
          });
          chart.setOption(chartTheme("#dc3545", "#64748b", "#e5e7eb"));
          const option = chart.getOption();
          assert.deepEqual(option.series[0].data, [1, 2]);
          assert.equal(option.series[0].smooth, true);
          assert.equal(option.series[0].lineStyle.color, "#dc3545");
          assert.equal(option.series[0].areaStyle.color.colorStops[1].color, "transparent");
          assert.equal(option.yAxis[0].axisLabel.formatter, formatter);
          assert.equal(option.tooltip[0].trigger, "axis");
          assert.equal(option.tooltip[0].formatter, formatter);
          assert.match(chart.renderToSVGString(), /#dc3545/i);
          assert.notEqual(metricColorToken.expenses, metricColorToken.patrimony);
          assert.notEqual(metricColorToken.income, metricColorToken.savings);
        } finally {
          chart.dispose();
        }
      });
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
