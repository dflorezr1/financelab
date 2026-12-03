import { createContext, useContext } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { DashboardPeriod, EvolutionMetric } from "./evolutionTypes.ts";

export const SelectionContext = createContext<{
  period: DashboardPeriod;
  setPeriod: Dispatch<SetStateAction<DashboardPeriod>>;
  evolutionMetric: EvolutionMetric;
  setEvolutionMetric: Dispatch<SetStateAction<EvolutionMetric>>;
} | null>(null);

export function useEvolutionSelection() {
  const selection = useContext(SelectionContext);
  if (!selection) {
    throw new Error("Evolution selection requires its route provider.");
  }
  return selection;
}
