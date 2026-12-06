import { useEffect, useState } from "react";
import type { useI18n } from "../../../shared/useI18n.ts";

import { loadTransactions } from "../transactionsApi.ts";
import { errorMessage } from "../transactionsHelpers.ts";
import type { LoadedData } from "../transactionsTypes.ts";

export function useTransactionsData(
  refreshKey: number,
  query: string,
  t: ReturnType<typeof useI18n>["t"],
) {
  const [loaded, setLoaded] = useState<LoadedData | null>(null);

  const [loadFailure, setLoadFailure] = useState<{
    key: string;
    message: string;
  } | null>(null);

  const dataKey = `${refreshKey}:${query}`;

  const data = loaded?.key === dataKey ? loaded : null;

  const loadError = loadFailure?.key === dataKey ? loadFailure.message : null;

  useEffect(() => {
    const controller = new AbortController();

    void loadTransactions(query, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) {
          return;
        }

        setLoaded({
          key: dataKey,
          ...result,
        });

        setLoadFailure(null);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }

        setLoaded(null);

        setLoadFailure({
          key: dataKey,
          message: errorMessage(error, t("transactionsLoadFailed")),
        });
      });

    return () => controller.abort();
  }, [dataKey, query, t]);

  const loading = data === null && loadError === null;

  return {
    data,
    loadError,
    loading,
  };
}
