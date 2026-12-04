import { NavLink } from "react-router-dom";
import { Icon } from "../../../shared/Icons.tsx";
import { ProgressBar } from "../../../shared/components/ProgressBar.tsx";
import { formatMonth, formatPercent } from "../../../shared/utils/budgetPresentation.ts";
import type { DashboardState } from "../hooks/useDashboard.ts";
import type { DashboardData } from "../../../shared/types/dashboard.ts";
import styles from "./BudgetProgressCard.module.css";

export function BudgetProgressCard({
  t,
  locale,
  monthlyBudget,
  money,
  data,
}: Pick<
  DashboardState,
  "t"
  | "locale"
  | "monthlyBudget"
  | "money"
> & { data: DashboardData }) {
  const month = formatMonth(monthlyBudget?.month ?? data.date_to, locale, false);
  return (
    <NavLink
      aria-label={`${t("monthlyBudget")}: ${month}`}
      className={`${styles.card}${monthlyBudget?.over_budget ? ` ${styles.over}` : ""}`}
      to="/budget"
    >
      <div className={styles.top}>
        <Icon className={styles.icon} name="pie" />
        <div className={styles.heading}>
          <strong>{t("budgetForMonth").replace("{month}", month)}</strong>
          {monthlyBudget && (
            <div className={styles.summary}>
              <strong>
                {formatPercent(
                  monthlyBudget.items.length > 0 ? monthlyBudget.percent : null,
                  locale,
                )}
              </strong>
              <span>{t("budgetConsumed")}</span>
            </div>
          )}
        </div>
        <Icon className={styles.arrow} name="chevron" />
      </div>
      {monthlyBudget ? (
        <>
          <ProgressBar
            as="span"
            label={t("budgetProgress")}
            value={monthlyBudget.progress_width}
            valueText={
              monthlyBudget.items.length === 0
                ? t("noBudgetLimits")
                : undefined
            }
            className={styles.track}
            fillClassName={monthlyBudget.over_budget ? styles.overFill : undefined}
          />
          {monthlyBudget.items.length > 0 ? (
            <div className={styles.amounts}>
              <span>
                {t("budgetSpent").replace("{amount}", money(monthlyBudget.spent))}
              </span>
              <span>
                {t("spentOf")} {money(monthlyBudget.amount)}
              </span>
            </div>
          ) : (
            <p className={styles.empty}>
              {t("budgetNoLimit")}
            </p>
          )}
        </>
      ) : (
        <p className={styles.empty}>{t("noBudgetLimits")}</p>
      )}
    </NavLink>
  );
}
