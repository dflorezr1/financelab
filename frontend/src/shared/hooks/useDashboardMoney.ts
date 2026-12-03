import { useMemo } from "react";
import type { DashboardData } from "../types/dashboard.ts";
import { formatExactMoney } from "../utils/accountPresentation.ts";

export function useDashboardMoney(
  data: DashboardData | null,
  amountsHidden: boolean,
  locale: "en" | "es",
) {
  return useMemo(
    () =>
      (amount: string) =>
        amountsHidden
          ? "••••"
          : formatExactMoney(
              amount,
              data?.currency_code ?? "EUR",
              locale,
              data?.currency_minor_unit ?? 2,
            ),
    [amountsHidden, data?.currency_code, data?.currency_minor_unit, locale],
  );
}
