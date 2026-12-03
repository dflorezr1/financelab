import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { BarChart, LineChart } from "echarts/charts";
import { GridComponent, LegendComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { EChartsOption } from "echarts";

echarts.use([
  BarChart,
  CanvasRenderer,
  GridComponent,
  LegendComponent,
  LineChart,
  TooltipComponent,
]);

export function ChartPanel({
  title,
  option,
  emptyText,
}: {
  title: string;
  option: EChartsOption;
  emptyText?: string;
}) {
  const chartElement = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = chartElement.current;
    if (!element || emptyText) {
      return;
    }
    const chart = echarts.init(element);
    chart.setOption(option);
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(element);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, [emptyText, option]);

  return (
    <section className="panel dashboard-chart">
      <h2>{title}</h2>
      {emptyText ? (
        <p className="dashboard-chart__empty">{emptyText}</p>
      ) : (
        <div
          aria-label={title}
          className="dashboard-chart__canvas"
          ref={chartElement}
          role="img"
        />
      )}
    </section>
  );
}
