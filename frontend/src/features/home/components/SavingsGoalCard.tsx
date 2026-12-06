import { Icon } from "../../../shared/Icons.tsx";
import { ProgressBar } from "../../../shared/components/ProgressBar.tsx";
import type { DashboardState } from "../hooks/useDashboard.ts";
import styles from "./SavingsGoalCard.module.css";

type Props = Pick<
  DashboardState,
  "t" | "money" | "goalTarget" | "openGoalEditor" | "goalProgress"
>;

export function SavingsGoalCard({
  t,
  money,
  goalTarget,
  openGoalEditor,
  goalProgress,
}: Props) {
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

            <strong>{goalTarget === null ? "—" : money(goalTarget)}</strong>

            <Icon name="edit" />
          </span>

          <strong>{goalProgress?.percentLabel ?? "—"}</strong>
        </span>

        <ProgressBar
          as="span"
          label={t("goalProgress")}
          value={goalProgress?.progressWidth ?? 0}
          valueText={goalProgress?.percentLabel ?? "—"}
          className={styles.track}
          fillClassName={styles.fill}
        />
      </button>
    </section>
  );
}
