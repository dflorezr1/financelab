import { evolutionMetricLabels } from "../evolutionConfig.ts";
import { formatRate } from "../evolutionHelpers.ts";
import { ChartPanel } from "./ChartPanel.tsx";
import { Card } from "../../../shared/components/Card.tsx";
import { MoneyAmount } from "../../../shared/components/MoneyAmount.tsx";
import { Icon } from "../../../shared/Icons.tsx";
import type { EvolutionState } from "../hooks/useEvolution.ts";
import type { DashboardData } from "../../../shared/types/dashboard.ts";
import styles from "./EvolutionCard.module.css";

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
  amountsHidden,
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
  | "amountsHidden"
> & { data: DashboardData }) {
  const moneyProps = {
    currencyCode: data.currency_code,
    minorUnit: data.currency_minor_unit,
    locale,
    hidden: amountsHidden,
  };
  return (
    <div className={styles.cards}>
      <Card aria-label={t("accountOverview")} className={styles.chartCard}>
        <div className={styles.summary}>
          <div className={styles.primary}>
            <span>{t(evolutionMetricLabels[evolutionMetric])}</span>
            <strong><MoneyAmount value={evolutionValue} {...moneyProps} /></strong>
          </div>
          {evolutionMetric === "patrimony" && (
            <div
              className={`${styles.change} ${data.net_worth_change.startsWith("-") ? styles.negative : styles.positive}`}
            >
              <span>{t("periodChange")}</span>
              <strong><MoneyAmount value={data.net_worth_change} {...moneyProps} /></strong>
              <small>{formatRate(data.net_worth_change_rate, locale)}</small>
            </div>
          )}
        </div>
        <div className={styles.chart}>
          {evolutionEndpoints && (
            <div className={styles.endpoints}>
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
            metric={evolutionMetric}
            title={t(evolutionMetricLabels[evolutionMetric])}
          />
        </div>
      </Card>
      <Card aria-label={t("accountOverview")} className={styles.details}>
        {evolutionDetails.map(([label, amount], index) => (
          <p key={label}>
            <Icon name={index === 0 ? "evolution" : "finance"} aria-hidden="true" />
            <span>{t(label)}</span>
            <strong>{amount}</strong>
          </p>
        ))}
      </Card>
    </div>
  );
}
