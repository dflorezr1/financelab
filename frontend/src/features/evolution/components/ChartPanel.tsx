import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { BarChart, LineChart } from "echarts/charts";
import { GridComponent, LegendComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { EChartsOption } from "echarts";
import type { EvolutionMetric } from "../evolutionTypes.ts";
import { chartTheme, metricColorToken } from "../evolutionConfig.ts";
import styles from "./ChartPanel.module.css";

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
  metric,
}: {
  title: string;
  option: EChartsOption;
  emptyText?: string;
  metric: EvolutionMetric;
}) {
  const chartElement = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = chartElement.current;
    if (!element || emptyText) {
      return;
    }
    const chart = echarts.init(element);
    chart.setOption(option);
    const tokens = getComputedStyle(element);
    const color = tokens.getPropertyValue(metricColorToken[metric]).trim();
    const label = tokens.getPropertyValue("--fl-color-text-secondary").trim();
    const grid = tokens.getPropertyValue("--fl-color-border-subtle").trim();
    chart.setOption(chartTheme(color, label, grid));
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(element);
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, [emptyText, metric, option]);

  return (
    <section className={styles.chart}>
      <h2 className={styles.title}>{title}</h2>
      {emptyText ? (
        <p className={styles.empty}>{emptyText}</p>
      ) : (
        <div
          aria-label={title}
          className={styles.canvas}
          ref={chartElement}
          role="img"
        />
      )}
    </section>
  );
}
