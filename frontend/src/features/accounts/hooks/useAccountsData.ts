import { useEffect, useMemo, useState } from "react";

import { useI18n } from "../../../shared/useI18n.ts";
import { groupAccountsByType } from "../../../shared/utils/accountPresentation.ts";

import { loadAccountOverview } from "../accountsApi.ts";
import { errorMessage } from "../accountsPresentation.ts";
import type { LoadedAccounts } from "../accountsTypes.ts";

export function useAccountsData(refreshKey: number) {
  const { t } = useI18n();

  const [loadedAccounts, setLoadedAccounts] = useState<LoadedAccounts | null>(
    null,
  );

  const currentData =
    loadedAccounts?.refreshKey === refreshKey ? loadedAccounts : null;

  const summary = currentData?.summary ?? null;
  const loadError = currentData?.error ?? null;
  const loading = currentData === null;

  useEffect(() => {
    const controller = new AbortController();

    void loadAccountOverview(controller.signal)
      .then(({ accounts, summary }) => {
        if (controller.signal.aborted) {
          return;
        }

        setLoadedAccounts({
          refreshKey,
          accounts,
          summary,
          error: null,
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }

        setLoadedAccounts({
          refreshKey,
          accounts: [],
          summary: null,
          error: errorMessage(error, t("accountsLoadFailed")),
        });
      });

    return () => controller.abort();
  }, [refreshKey, t]);

  const accountsByType = useMemo(
    () => groupAccountsByType(currentData?.accounts ?? []),
    [currentData],
  );

  const balances = useMemo(
    () => new Map(summary?.balances.map((item) => [item.account_id, item])),
    [summary],
  );

  return {
    currentData,
    summary,
    loadError,
    loading,
    accountsByType,
    balances,
  };
}
