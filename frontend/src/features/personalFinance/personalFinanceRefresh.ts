import { createContext, useContext } from "react";

type RefreshContextValue = {
  refreshKey: number;
  refresh: () => void;
};

export const RefreshContext = createContext<RefreshContextValue | null>(null);

export function usePersonalFinanceRefresh(): RefreshContextValue {
  const context = useContext(RefreshContext);
  if (!context) {
    throw new Error("Personal Finance pages must be rendered inside their layout.");
  }
  return context;
}
