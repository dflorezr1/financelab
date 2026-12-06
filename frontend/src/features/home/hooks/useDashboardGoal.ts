import { useState } from "react";
import type { FormEvent } from "react";

import type { useI18n } from "../../../shared/useI18n.ts";
import type { Locale } from "../../../shared/i18nContext.ts";
import { formatInputAmount } from "../../../shared/utils/accountPresentation.ts";
import type { HomeGoal } from "../homeTypes.ts";
import { createGoal, loadGoals, updateGoal } from "../homeApi.ts";
import { normalizeGoalTarget } from "../goalPresentation.ts";

export function useDashboardGoal(
  goal: HomeGoal | null,
  refresh: () => void,
  t: ReturnType<typeof useI18n>["t"],
  locale: Locale,
) {
  const [goalAmount, setGoalAmount] = useState("");
  const [amountEdited, setAmountEdited] = useState(false);
  const [goalDialogOpen, setGoalDialogOpen] = useState(false);
  const [goalError, setGoalError] = useState<string | null>(null);
  const [goalSaving, setGoalSaving] = useState(false);

  function openGoalEditor() {
    setGoalAmount(goal ? formatInputAmount(goal.target_amount, locale) : "");
    setAmountEdited(false);
    setGoalError(null);
    setGoalDialogOpen(true);
  }

  async function submitGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (goalSaving) {
      return;
    }

    const normalized =
      goal && !amountEdited ? goal.target_amount : normalizeGoalTarget(goalAmount);

    if (normalized === null) {
      setGoalError(t("goalInvalid"));
      return;
    }

    setGoalSaving(true);
    setGoalError(null);

    try {
      if (goal) {
        const goals = await loadGoals();
        const existing = goals.find((item) => item.id === goal.id);

        if (!existing) {
          throw new Error(t("goalSaveFailed"));
        }

        await updateGoal(goal.id, {
          name: existing.name,
          target_amount: normalized,
          target_date: existing.target_date,
        });
      } else {
        await createGoal({
          name: t("financialGoal"),
          target_amount: normalized,
          target_date: null,
        });
      }

      setGoalDialogOpen(false);
      refresh();
    } catch (error) {
      setGoalError(
        error instanceof Error ? error.message : t("goalSaveFailed"),
      );
    } finally {
      setGoalSaving(false);
    }
  }

  return {
    goalTarget: goal?.target_amount ?? null,
    goalAmount,
    setGoalAmount: (value: string) => {
      setGoalAmount(value);
      setAmountEdited(true);
    },
    goalDialogOpen,
    setGoalDialogOpen,
    goalError,
    goalSaving,
    openGoalEditor,
    submitGoal,
  };
}
