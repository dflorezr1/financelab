import { evolutionMetrics, evolutionMetricLabels, periods, periodLabels } from "../evolutionConfig.ts";
import type { EvolutionState } from "../hooks/useEvolution.ts";
import styles from "./EvolutionControls.module.css";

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
    <div className={styles.controls}>
      <div
        aria-label={t("evolutionMetric")}
        className={styles.metrics}
        role="group"
      >
        {evolutionMetrics.map((metric) => (
          <button
            aria-pressed={evolutionMetric === metric}
            className={styles.option}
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
        className={styles.periods}
        role="group"
      >
        {periods.map((months) => (
          <button
            aria-pressed={period === months}
            className={styles.option}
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
