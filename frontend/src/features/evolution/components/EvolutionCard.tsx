import { evolutionMetricLabels } from "../evolutionConfig.ts";
import { formatRate } from "../evolutionHelpers.ts";
import { ChartPanel } from "./ChartPanel.tsx";
import type { EvolutionState } from "../hooks/useEvolution.ts";
import type { DashboardData } from "../../../shared/types/dashboard.ts";

export function EvolutionCard({
  t,
  evolutionMetric,
  evolutionValue,
  money,
  locale,
  evolutionDetails,
  evolutionEndpoints,
  evolutionPoints,
  evolutionOption,
  data,
}: Pick<
  EvolutionState,
  "t"
  | "evolutionMetric"
  | "evolutionValue"
  | "money"
  | "locale"
  | "evolutionDetails"
  | "evolutionEndpoints"
  | "evolutionPoints"
  | "evolutionOption"
> & { data: DashboardData }) {
  return (
    <section
      aria-label={t("accountOverview")}
      className="dashboard-evolution-card"
    >
      <div className="dashboard-evolution-summary">
        <div className="dashboard-evolution-summary__primary">
          <span>{t(evolutionMetricLabels[evolutionMetric])}</span>
          <strong>{money(evolutionValue)}</strong>
        </div>
        {evolutionMetric === "patrimony" && (
          <div
            className={`dashboard-evolution-summary__change${data.net_worth_change.startsWith("-") ? " dashboard-evolution-summary__change--negative" : ""}`}
          >
            <span>{t("periodChange")}</span>
            <strong>{money(data.net_worth_change)}</strong>
            <small>
              {formatRate(data.net_worth_change_rate, locale)}
            </small>
          </div>
        )}
        <div className="dashboard-evolution-summary__details">
          {evolutionDetails.map(([label, amount]) => (
            <p key={label}>
              <span>{t(label)}</span>
              <strong>{amount}</strong>
            </p>
          ))}
        </div>
      </div>
      <div className="dashboard-evolution-chart">
        {evolutionEndpoints && (
          <div className="dashboard-evolution-endpoints">
            <span>
              <small>{t("periodStart")}</small>
              <strong>{money(evolutionEndpoints.start.amount)}</strong>
            </span>
            <span>
              <small>{t("periodEnd")}</small>
              <strong>{money(evolutionEndpoints.end.amount)}</strong>
            </span>
          </div>
        )}
        <ChartPanel
          emptyText={
            evolutionPoints.every((point) => Number(point.amount) === 0)
              ? t("noDashboardActivity")
              : undefined
          }
          option={evolutionOption}
          title={t(evolutionMetricLabels[evolutionMetric])}
        />
      </div>
    </section>
  );
}
