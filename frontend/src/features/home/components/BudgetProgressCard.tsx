import { NavLink } from "react-router-dom";
import { Icon } from "../../../shared/Icons.tsx";
import { formatMonth, formatPercent } from "../../../shared/utils/budgetPresentation.ts";
import type { DashboardState } from "../hooks/useDashboard.ts";
import type { DashboardData } from "../../../shared/types/dashboard.ts";

export function BudgetProgressCard({
  t,
  currentMonth,
  locale,
  monthlyBudget,
  money,
  data,
}: Pick<
  DashboardState,
  "t"
  | "currentMonth"
  | "locale"
  | "monthlyBudget"
  | "money"
> & { data: DashboardData }) {
  return (
    <NavLink
      aria-label={`${t("monthlyBudget")}: ${formatMonth(currentMonth?.month ?? data.date_to, locale, false)}`}
      className={`dashboard-budget${monthlyBudget?.over_budget ? " dashboard-budget--over" : ""}`}
      to="/budget"
    >
      <div className="dashboard-budget__top">
        <div className="dashboard-budget__heading">
          <span className="dashboard-budget__icon">
            <Icon name="pie" />
          </span>
          <span className="dashboard-budget__title">
            <strong>
              {t("budgetForMonth").replace(
                "{month}",
                formatMonth(currentMonth?.month ?? data.date_to, locale, false),
              )}
            </strong>
          </span>
        </div>
        {monthlyBudget && (
          <div className="dashboard-budget__summary">
            <strong>
              {formatPercent(
                monthlyBudget.items.length > 0 ? monthlyBudget.percent : null,
                locale,
              )}
            </strong>
            <span>{t("budgetConsumed")}</span>
          </div>
        )}
        <Icon className="dashboard-budget__arrow" name="chevron" />
      </div>
      {monthlyBudget ? (
        <>
          <span
            aria-label={t("budgetProgress")}
            aria-valuemax={100}
            aria-valuemin={0}
            aria-valuenow={Number(monthlyBudget.progress_width)}
            aria-valuetext={
              monthlyBudget.items.length === 0
                ? t("noBudgetLimits")
                : undefined
            }
            className="dashboard-budget__track"
            role="progressbar"
          >
            <span
              className="dashboard-budget__fill"
              style={{ width: `${monthlyBudget.progress_width}%` }}
            />
          </span>
          {monthlyBudget.items.length > 0 ? (
            <div className="dashboard-budget__amounts">
              <span>
                {t("budgetSpent").replace("{amount}", money(monthlyBudget.spent))}
              </span>
              <span>
                {t("spentOf")} {money(monthlyBudget.amount)}
              </span>
            </div>
          ) : (
            <p className="dashboard-budget__empty dashboard-budget__empty--center">
              {t("budgetNoLimit")}
            </p>
          )}
        </>
      ) : (
        <p className="dashboard-budget__empty">{t("noBudgetLimits")}</p>
      )}
    </NavLink>
  );
}
