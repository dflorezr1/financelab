import { useState } from "react";
import type { ReactNode } from "react";
import { SelectionContext } from "./evolutionSelection.tsx";
import type { DashboardPeriod, EvolutionMetric } from "./evolutionTypes.ts";

export function EvolutionSelectionProvider({ children }: { children: ReactNode }) {
  const [period, setPeriod] = useState<DashboardPeriod>(1);
  const [evolutionMetric, setEvolutionMetric] = useState<EvolutionMetric>("patrimony");
  return (
    <SelectionContext.Provider value={{ period, setPeriod, evolutionMetric, setEvolutionMetric }}>
      {children}
    </SelectionContext.Provider>
  );
}
