import { Icon } from "../../../shared/Icons.tsx";
import { Dialog } from "../../../shared/components/Dialog.tsx";
import { Button } from "../../../shared/components/Button.tsx";
import { MoneyInput } from "../../../shared/components/MoneyInput.tsx";
import type { DashboardState } from "../hooks/useDashboard.ts";
import styles from "./GoalDialog.module.css";

type Props = Pick<
  DashboardState,
  | "t"
  | "setGoalDialogOpen"
  | "submitGoal"
  | "setGoalAmount"
  | "goalAmount"
  | "goalError"
  | "goalSaving"
>;

export function GoalDialog({
  t,
  setGoalDialogOpen,
  submitGoal,
  setGoalAmount,
  goalAmount,
  goalError,
  goalSaving,
}: Props) {
  return (
    <Dialog
      backdropClassName={styles.backdrop}
      className={styles.dialog}
      labelledBy="goal-dialog-title"
      onClose={() => setGoalDialogOpen(false)}
      dismissDisabled={goalSaving}
    >
      <div className={styles.heading}>
        <h2 id="goal-dialog-title">{t("editGoal")}</h2>

        <button
          aria-label={t("cancel")}
          className={styles.close}
          disabled={goalSaving}
          onClick={() => setGoalDialogOpen(false)}
          type="button"
        >
          <Icon name="close" />
        </button>
      </div>

      <form
        className={styles.form}
        onSubmit={(event) => void submitGoal(event)}
      >
        <label htmlFor="goal-target">{t("goalTarget")}</label>

        <MoneyInput
          autoComplete="off"
          id="goal-target"
          disabled={goalSaving}
          onValueChange={setGoalAmount}
          pattern="[0-9]{1,17}([.,][0-9]{1,2})?"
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
            disabled={goalSaving}
            onClick={() => setGoalDialogOpen(false)}
            type="button"
          >
            {t("cancel")}
          </Button>

          <Button disabled={goalSaving} type="submit">
            {goalSaving ? t("saving") : t("save")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
