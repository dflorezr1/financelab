import { useEffect, useState } from "react";

import { loadHome } from "../homeApi.ts";
import type { HomeData } from "../homeTypes.ts";
import type { useI18n } from "../../../shared/useI18n.ts";

type LoadedHomeData = {
  refreshKey: number;
  data: HomeData;
};

type HomeLoadError = {
  refreshKey: number;
  message: string;
};

export function useHomeData(
  refreshKey: number,
  t: ReturnType<typeof useI18n>["t"],
) {
  const [loaded, setLoaded] = useState<LoadedHomeData | null>(null);
  const [loadError, setLoadError] = useState<HomeLoadError | null>(null);

  const data = loaded?.refreshKey === refreshKey ? loaded.data : null;

  const error = loadError?.refreshKey === refreshKey ? loadError.message : null;

  const loading = data === null && error === null;

  useEffect(() => {
    const controller = new AbortController();

    void loadHome(controller.signal)
      .then((response) => {
        if (controller.signal.aborted) {
          return;
        }

        setLoaded({
          refreshKey,
          data: response,
        });

        setLoadError(null);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) {
          return;
        }

        setLoadError({
          refreshKey,
          message:
            cause instanceof Error ? cause.message : t("dashboardLoadFailed"),
        });
      });

    return () => controller.abort();
  }, [refreshKey, t]);

  return {
    data,
    error,
    loading,
  };
}
