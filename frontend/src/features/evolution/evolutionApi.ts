import { apiRequest } from "../auth/apiClient.ts";
import type {
  DashboardPeriod,
  EvolutionPeriod,
  EvolutionData,
} from "./evolutionTypes.ts";

const apiPeriods: Record<DashboardPeriod, EvolutionPeriod> = {
  0: "all",
  1: "1m",
  3: "3m",
  6: "6m",
  12: "12m",
};

export function loadEvolution(
  period: DashboardPeriod,
  signal?: AbortSignal,
): Promise<EvolutionData> {
  return apiRequest<EvolutionData>(`/evolution?period=${apiPeriods[period]}`, {
    signal,
  });
}
