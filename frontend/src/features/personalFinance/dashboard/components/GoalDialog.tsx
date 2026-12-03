import { Icon } from "../../../../shared/Icons.tsx";
import type { DashboardState } from "../hooks/useDashboard.ts";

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
    <div
      className="dashboard-goal__backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          setGoalDialogOpen(false);
        }
      }}
    >
      <section
        aria-labelledby="goal-dialog-title"
        aria-modal="true"
        className="dashboard-goal__dialog"
        role="dialog"
      >
        <div className="dashboard-goal__dialog-heading">
          <h2 id="goal-dialog-title">{t("editGoal")}</h2>
          <button
            aria-label={t("cancel")}
            className="icon-button"
            onClick={() => setGoalDialogOpen(false)}
            type="button"
          >
            <Icon name="close" />
          </button>
        </div>
        <form
          className="dashboard-goal__form"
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
            <p className="form-error" role="alert">
              {goalError}
            </p>
          )}
          <div className="dashboard-goal__dialog-actions">
            <button
              className="secondary-button"
              onClick={() => setGoalDialogOpen(false)}
              type="button"
            >
              {t("cancel")}
            </button>
            <button className="primary-button" type="submit">
              {t("save")}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
