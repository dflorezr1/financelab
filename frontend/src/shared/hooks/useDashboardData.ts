import { useEffect, useState } from "react";
import type { useI18n } from "../useI18n.ts";
import type { DashboardData } from "../types/dashboard.ts";
import { loadDashboardData } from "../utils/dashboardData.ts";
import type { DashboardRequest, ExtraLoader } from "../utils/dashboardData.ts";

export function useDashboardData<T = never>(
  activeWorkspaceId: string | null,
  requestPeriod: number,
  refreshKey: number,
  t: ReturnType<typeof useI18n>["t"],
  request: DashboardRequest,
  loadExtra?: ExtraLoader<T>,
) {
  const [loaded, setLoaded] = useState<{
    key: string;
    data: DashboardData;
    extra: T | null;
  } | null>(null);
  const [loadError, setLoadError] = useState<{ key: string; message: string } | null>(
    null,
  );
  const requestKey = `${activeWorkspaceId ?? ""}:${requestPeriod}:${refreshKey}`;
  const data = loaded?.key === requestKey ? loaded.data : null;
  const extra = loaded?.key === requestKey ? loaded.extra : null;
  const error = loadError?.key === requestKey ? loadError.message : null;

  useEffect(() => {
    if (!activeWorkspaceId) {
      return;
    }
    const controller = new AbortController();
    void loadDashboardData(activeWorkspaceId, requestPeriod, controller.signal, request, loadExtra)
      .then(({ data: response, extra: nextExtra }) => {
        if (controller.signal.aborted) {
          return;
        }
        setLoaded({ key: requestKey, data: response, extra: nextExtra });
        setLoadError(null);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError({
            key: requestKey,
            message: cause instanceof Error ? cause.message : t("dashboardLoadFailed"),
          });
        }
      });
    return () => controller.abort();
  }, [activeWorkspaceId, loadExtra, request, requestKey, requestPeriod, t]);

  return { data, extra, error };
}
