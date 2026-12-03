import { Icon } from "../../../shared/Icons.tsx";
import { ProgressBar } from "../../../shared/components/ProgressBar.tsx";
import type { DashboardState } from "../hooks/useDashboard.ts";

export function SavingsGoalCard({
  t,
  money,
  goalTarget,
  goalNotice,
  openGoalEditor,
  goalProgress,
}: Pick<
  DashboardState,
  "t"
  | "money"
  | "goalTarget"
  | "goalNotice"
  | "openGoalEditor"
> & { goalProgress: NonNullable<DashboardState["goalProgress"]> }) {
  return (
    <section aria-label={t("financialGoal")} className="dashboard-goal">
      <button
        aria-label={t("manageGoal")}
        className="dashboard-goal__trigger"
        onClick={openGoalEditor}
        type="button"
      >
        <span className="dashboard-goal__heading">
          <span className="dashboard-goal__title">
            {t("goalTarget")}
          </span>
          <strong>{money(goalTarget)}</strong>
          <Icon name="edit" />
        </span>
        <span className="dashboard-goal__progress">
          <ProgressBar
            as="span"
            label={t("goalProgress")}
            value={goalProgress.progressWidth}
            valueText={goalProgress.percentLabel}
            className="dashboard-goal__track"
            fillClassName="dashboard-goal__fill"
          />
          <strong>{goalProgress.percentLabel}</strong>
        </span>
      </button>
      {goalNotice && (
        <p className="dashboard-goal__notice" role="status">
          {t(goalNotice)}
        </p>
      )}
    </section>
  );
}
