import { Icon } from "../../../shared/Icons.tsx";
import { ProgressBar } from "../../../shared/components/ProgressBar.tsx";
import type { DashboardState } from "../hooks/useDashboard.ts";
import styles from "./SavingsGoalCard.module.css";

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
    <section aria-label={t("financialGoal")} className={styles.goal}>
      <button
        aria-label={t("manageGoal")}
        className={styles.trigger}
        onClick={openGoalEditor}
        type="button"
      >
        <span className={styles.heading}>
          <span className={styles.target}>
            <span>{t("goalTarget")}</span>
            <strong>{money(goalTarget)}</strong>
            <Icon name="edit" />
          </span>
          <strong>{goalProgress.percentLabel}</strong>
        </span>
        <ProgressBar
          as="span"
          label={t("goalProgress")}
          value={goalProgress.progressWidth}
          valueText={goalProgress.percentLabel}
          className={styles.track}
          fillClassName={styles.fill}
        />
      </button>
      {goalNotice && (
        <p className={styles.notice} role="status">
          {t(goalNotice)}
        </p>
      )}
    </section>
  );
}
