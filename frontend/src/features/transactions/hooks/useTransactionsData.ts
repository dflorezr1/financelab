import { useEffect, useState } from "react";
import type { useI18n } from "../../../shared/useI18n.ts";
import { loadTransactions } from "../transactionsApi.ts";
import { errorMessage } from "../transactionsHelpers.ts";
import type { LoadedData } from "../transactionsTypes.ts";

export function useTransactionsData(
  workspaceId: string | null,
  refreshKey: number,
  query: string,
  t: ReturnType<typeof useI18n>["t"],
) {
  const [loaded, setLoaded] = useState<LoadedData | null>(null);
  const [loadFailure, setLoadFailure] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const dataKey = `${workspaceId ?? ""}:${refreshKey}:${query}`;
  const data = loaded?.key === dataKey ? loaded : null;
  const loadError =
    loadFailure?.key === dataKey ? loadFailure.message : null;

  useEffect(() => {
    if (!workspaceId) {
      return;
    }
    const controller = new AbortController();
    void loadTransactions(workspaceId, query, controller.signal)
      .then(([accounts, categories, entries, summary]) => {
        setLoaded({ key: dataKey, accounts, categories, entries, summary });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setLoaded(null);
          setLoadFailure({
            key: dataKey,
            message: errorMessage(error, t("transactionsLoadFailed")),
          });
        }
      });
    return () => controller.abort();
  }, [dataKey, query, t, workspaceId]);

  const loading = workspaceId !== null && data === null && loadError === null;
  return { data, loadError, loading };
}
