import { createContext, useContext } from "react";

type AmountVisibilityContextValue = {
  amountsHidden: boolean;
  toggleAmountsHidden: () => void;
};

export const AmountVisibilityContext =
  createContext<AmountVisibilityContextValue | null>(null);

export function useAmountVisibility(): AmountVisibilityContextValue {
  const context = useContext(AmountVisibilityContext);
  if (!context) {
    throw new Error("Amount visibility must be used inside its provider.");
  }
  return context;
}
