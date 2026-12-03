import { useEffect, useMemo, useState } from "react";
import { useI18n } from "../../../shared/useI18n.ts";
import { groupAccountsByType } from "../../../shared/utils/accountPresentation.ts";
import { loadAccountOverview } from "../accountsApi.ts";
import { errorMessage } from "../accountsPresentation.ts";
import type { LoadedAccounts } from "../accountsTypes.ts";

export function useAccountsData(workspaceId: string | null, refreshKey: number) {
  const { t } = useI18n();
  const [loadedAccounts, setLoadedAccounts] = useState<LoadedAccounts | null>(
    null,
  );
  const currentData =
    loadedAccounts?.refreshKey === refreshKey ? loadedAccounts : null;
  const summary = currentData?.summary ?? null;
  const loadError = currentData?.error ?? null;
  const loading = workspaceId !== null && currentData === null;

  useEffect(() => {
    if (!workspaceId) {
      return;
    }

    const controller = new AbortController();
    void loadAccountOverview(workspaceId, controller.signal)
      .then(({ accounts, summary: nextSummary }) => {
        setLoadedAccounts({
          refreshKey,
          accounts,
          summary: nextSummary,
          error: null,
        });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setLoadedAccounts({
            refreshKey,
            accounts: [],
            summary: null,
            error: errorMessage(error, t("accountsLoadFailed")),
          });
        }
      });

    return () => controller.abort();
  }, [refreshKey, t, workspaceId]);

  const accountsByType = useMemo(
    () => groupAccountsByType(currentData?.accounts ?? []),
    [currentData],
  );
  const balances = useMemo(
    () => new Map(summary?.balances.map((item) => [item.account_id, item])),
    [summary],
  );

  return { currentData, summary, loadError, loading, accountsByType, balances };
}
