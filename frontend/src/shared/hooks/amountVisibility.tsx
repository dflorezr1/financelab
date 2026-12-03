import { useState } from "react";
import type { ReactNode } from "react";
import { AmountVisibilityContext } from "./useAmountVisibility.ts";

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
