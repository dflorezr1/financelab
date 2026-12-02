import { createContext, useContext, useState } from "react";
import type { ReactNode } from "react";

type AmountVisibilityContextValue = {
  amountsHidden: boolean;
  toggleAmountsHidden: () => void;
};

const AmountVisibilityContext =
  createContext<AmountVisibilityContextValue | null>(null);

export function AmountVisibilityProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [amountsHidden, setAmountsHidden] = useState(false);

  return (
    <AmountVisibilityContext.Provider
      value={{
        amountsHidden,
        toggleAmountsHidden: () =>
          setAmountsHidden((current) => !current),
      }}
    >
      {children}
    </AmountVisibilityContext.Provider>
  );
}

export function useAmountVisibility(): AmountVisibilityContextValue {
  const context = useContext(AmountVisibilityContext);
  if (!context) {
    throw new Error("Amount visibility must be used inside its provider.");
  }
  return context;
}
