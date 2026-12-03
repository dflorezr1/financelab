import type { DashboardData } from "../types/dashboard.ts";

export type DashboardRequest = (
  path: string,
  init: { signal: AbortSignal },
) => Promise<DashboardData>;

export type ExtraLoader<T> = (
  workspaceId: string,
  dashboard: Promise<DashboardData>,
  signal: AbortSignal,
) => Promise<T>;

export async function loadDashboardData<T>(
  workspaceId: string,
  period: number,
  signal: AbortSignal,
  request: DashboardRequest,
  loadExtra?: ExtraLoader<T>,
) {
  const dashboard = request(
    `/workspaces/${workspaceId}/dashboard?months=${period}`,
    { signal },
  );
  const extraRequest = loadExtra
    ? loadExtra(workspaceId, dashboard, signal)
    : Promise.resolve(null);
  const [data, extra] = await Promise.all([dashboard, extraRequest]);
  return { data, extra };
}
