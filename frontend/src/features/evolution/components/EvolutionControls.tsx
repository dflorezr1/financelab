import { evolutionMetrics, evolutionMetricLabels, periods, periodLabels } from "../evolutionConfig.ts";
import type { EvolutionState } from "../hooks/useEvolution.ts";

export function EvolutionControls({
  t,
  evolutionMetric,
  setEvolutionMetric,
  period,
  setPeriod,
}: Pick<
  EvolutionState,
  "t"
  | "evolutionMetric"
  | "setEvolutionMetric"
  | "period"
  | "setPeriod"
>) {
  return (
    <div className="dashboard-evolution-controls">
      <div
        aria-label={t("evolutionMetric")}
        className="dashboard-evolution-metrics"
        role="group"
      >
        {evolutionMetrics.map((metric) => (
          <button
            aria-pressed={evolutionMetric === metric}
            className={
              evolutionMetric === metric
                ? "dashboard-evolution-metrics__option dashboard-evolution-metrics__option--active"
                : "dashboard-evolution-metrics__option"
            }
            key={metric}
            onClick={() => setEvolutionMetric(metric)}
            type="button"
          >
            {t(evolutionMetricLabels[metric])}
          </button>
        ))}
      </div>
      <div
        aria-label={t("period")}
        className="dashboard-evolution-periods"
        role="group"
      >
        {periods.map((months) => (
          <button
            aria-pressed={period === months}
            className={
              period === months
                ? "dashboard-evolution-periods__option dashboard-evolution-periods__option--active"
                : "dashboard-evolution-periods__option"
            }
            key={months}
            onClick={() => setPeriod(months)}
            type="button"
          >
            {t(periodLabels[months])}
          </button>
        ))}
      </div>
    </div>
  );
}
