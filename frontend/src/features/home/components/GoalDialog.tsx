import { Icon } from "../../../shared/Icons.tsx";
import { Dialog } from "../../../shared/components/Dialog.tsx";
import { Button } from "../../../shared/components/Button.tsx";
import type { DashboardState } from "../hooks/useDashboard.ts";
import styles from "./GoalDialog.module.css";

export function GoalDialog({
  t,
  setGoalDialogOpen,
  submitGoal,
  setGoalAmount,
  goalAmount,
  goalError,
}: Pick<
  DashboardState,
  "t"
  | "setGoalDialogOpen"
  | "submitGoal"
  | "setGoalAmount"
  | "goalAmount"
  | "goalError"
>) {
  return (
    <Dialog
      backdropClassName={styles.backdrop}
      className={styles.dialog}
      labelledBy="goal-dialog-title"
      onClose={() => setGoalDialogOpen(false)}
    >
      <div className={styles.heading}>
        <h2 id="goal-dialog-title">{t("editGoal")}</h2>
        <button
          aria-label={t("cancel")}
          className={styles.close}
          onClick={() => setGoalDialogOpen(false)}
          type="button"
        >
          <Icon name="close" />
        </button>
      </div>
      <form
        className={styles.form}
        onSubmit={submitGoal}
      >
        <label htmlFor="goal-target">{t("goalTarget")}</label>
        <input
          autoComplete="off"
          id="goal-target"
          inputMode="decimal"
          onChange={(event) => setGoalAmount(event.target.value)}
          pattern="[0-9]+([.,][0-9]{1,2})?"
          placeholder="100000,00"
          required
          value={goalAmount}
        />
        {goalError && (
          <p className={styles.error} role="alert">
            {goalError}
          </p>
        )}
        <div className={styles.actions}>
          <Button
            variant="secondary"
            onClick={() => setGoalDialogOpen(false)}
            type="button"
          >
            {t("cancel")}
          </Button>
          <Button type="submit">
            {t("save")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
