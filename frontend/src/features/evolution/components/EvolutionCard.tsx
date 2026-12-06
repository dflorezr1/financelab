import { evolutionMetricLabels } from "../evolutionConfig.ts";
import { formatRate } from "../evolutionHelpers.ts";
import { ChartPanel } from "./ChartPanel.tsx";

import { Card } from "../../../shared/components/Card.tsx";
import { MoneyAmount } from "../../../shared/components/MoneyAmount.tsx";
import { Icon } from "../../../shared/Icons.tsx";

import type { EvolutionState } from "../hooks/useEvolution.ts";
import type { EvolutionData } from "../evolutionTypes.ts";

import styles from "./EvolutionCard.module.css";

type Props = Pick<
  EvolutionState,
  | "t"
  | "evolutionMetric"
  | "evolutionValue"
  | "money"
  | "locale"
  | "evolutionDetails"
  | "evolutionEndpoints"
  | "evolutionPoints"
  | "evolutionOption"
  | "amountsHidden"
  | "currency"
  | "minorUnit"
> & {
  data: EvolutionData;
};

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
  currency,
  minorUnit,
  data,
}: Props) {
  const moneyProps = {
    currencyCode: currency,
    minorUnit,
    locale,
    hidden: amountsHidden,
  };

  return (
    <div className={styles.cards}>
      <Card aria-label={t("accountOverview")} className={styles.chartCard}>
        <div className={styles.summary}>
          <div className={styles.primary}>
            <span>{t(evolutionMetricLabels[evolutionMetric])}</span>

            <strong>
              <MoneyAmount value={evolutionValue} {...moneyProps} />
            </strong>
          </div>

          {evolutionMetric === "patrimony" && (
            <div
              className={`${styles.change} ${
                data.variation.startsWith("-")
                  ? styles.negative
                  : styles.positive
              }`}
            >
              <span>{t("periodChange")}</span>

              <strong>
                <MoneyAmount value={data.variation} {...moneyProps} />
              </strong>

              <small>
                {amountsHidden
                  ? "••••"
                  : formatRate(data.variation_percentage, locale)}
              </small>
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
            <Icon
              name={index === 0 ? "evolution" : "finance"}
              aria-hidden="true"
            />

            <span>{t(label)}</span>

            <strong>{amount}</strong>
          </p>
        ))}
      </Card>
    </div>
  );
}
