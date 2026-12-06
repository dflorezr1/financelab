import { NavLink } from "react-router-dom";
import { Icon } from "../../../shared/Icons.tsx";
import { ProgressBar } from "../../../shared/components/ProgressBar.tsx";
import {
  formatMonth,
  formatPercent,
  monthKey,
} from "../../../shared/utils/budgetPresentation.ts";
import type { DashboardState } from "../hooks/useDashboard.ts";
import styles from "./BudgetProgressCard.module.css";

type Props = Pick<DashboardState, "t" | "locale" | "monthlyBudget" | "money">;

export function BudgetProgressCard({ t, locale, monthlyBudget, money }: Props) {
  const month = formatMonth(monthKey(new Date()), locale, false);

  const percent = monthlyBudget?.progress ?? null;
  const progress = Number(percent ?? 0);

  const progressWidth = Number.isFinite(progress)
    ? Math.min(100, Math.max(0, progress))
    : 0;

  const overBudget =
    progress > 100 || /^-/.test(monthlyBudget?.remaining_amount ?? "0");

  const hasBudget = monthlyBudget !== null && percent !== null;

  return (
    <NavLink
      aria-label={`${t("monthlyBudget")}: ${month}`}
      className={`${styles.card}${overBudget ? ` ${styles.over}` : ""}`}
      to="/budget"
    >
      <div className={styles.top}>
        <Icon className={styles.icon} name="pie" />

        <div className={styles.heading}>
          <strong>{t("budgetForMonth").replace("{month}", month)}</strong>

          <div className={styles.summary}>
            <strong>{formatPercent(percent, locale)}</strong>

            <span>{t("budgetConsumed")}</span>
          </div>
        </div>

        <Icon className={styles.arrow} name="chevron" />
      </div>

      <ProgressBar
        as="span"
        label={t("budgetProgress")}
        value={progressWidth}
        valueText={
          hasBudget ? formatPercent(percent, locale) : t("noBudgetLimits")
        }
        className={styles.track}
        fillClassName={overBudget ? styles.overFill : undefined}
      />

      {hasBudget ? (
        <div className={styles.amounts}>
          <span>
            {t("budgetSpent").replace(
              "{amount}",
              money(monthlyBudget.spent_amount),
            )}
          </span>

          <span>
            {t("spentOf")} {money(monthlyBudget.limit_amount)}
          </span>
        </div>
      ) : (
        <p className={styles.empty}>{t("budgetNoLimit")}</p>
      )}
    </NavLink>
  );
}
