import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import type { TranslationKey } from "../../../../shared/i18nContext.ts";
import type { useI18n } from "../../../../shared/useI18n.ts";
import { defaultGoalTarget } from "../dashboardConfig.ts";
import { readGoalPreference } from "../dashboardHelpers.ts";
import { normalizeGoalTarget } from "../goalPresentation.ts";

export function useDashboardGoal(
  activeWorkspaceId: string | null,
  t: ReturnType<typeof useI18n>["t"],
) {
  const [storedGoal] = useState(() => readGoalPreference(activeWorkspaceId));
  const [goalTarget, setGoalTarget] = useState(storedGoal.target);
  const [goalAmount, setGoalAmount] = useState(defaultGoalTarget);
  const [goalDialogOpen, setGoalDialogOpen] = useState(false);
  const [goalError, setGoalError] = useState<string | null>(null);
  const [goalNotice, setGoalNotice] = useState<TranslationKey | null>(
    storedGoal.notice,
  );

  useEffect(() => {
    if (!goalDialogOpen) {
      return;
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setGoalDialogOpen(false);
      }
    }
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [goalDialogOpen]);

  function openGoalEditor() {
    setGoalAmount(goalTarget);
    setGoalError(null);
    setGoalDialogOpen(true);
  }

  function submitGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = normalizeGoalTarget(goalAmount);
    if (!normalized) {
      setGoalError(t("goalInvalid"));
      return;
    }
    if (!activeWorkspaceId) {
      return;
    }
    setGoalTarget(normalized);
    setGoalDialogOpen(false);
    setGoalError(null);
    setGoalNotice(null);
    try {
      window.localStorage.setItem(
        `financelab:financial-goal:${activeWorkspaceId}`,
        normalized,
      );
    } catch {
      setGoalNotice("goalSaveFailed");
    }
  }

  return {
    goalTarget, goalAmount, setGoalAmount, goalDialogOpen, setGoalDialogOpen,
    goalError, goalNotice, openGoalEditor, submitGoal,
  };
}
