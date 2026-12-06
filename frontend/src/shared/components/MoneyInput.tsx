import type { ComponentProps } from "react";

import { useI18n } from "../useI18n.ts";

type Props = Omit<ComponentProps<"input">, "inputMode" | "onChange" | "value"> & {
  value: string;
  onValueChange: (value: string) => void;
};

export function MoneyInput({ value, onValueChange, ...props }: Props) {
  const { t } = useI18n();

  return (
    <input
      {...props}
      inputMode="decimal"
      value={value}
      onChange={(event) => {
        const input = event.currentTarget;
        const separator = input.value.search(/[.,]/);
        if (separator >= 0 && input.value.length - separator - 1 > 2) {
          input.setCustomValidity(t("amountMaxTwoDecimals"));
          input.reportValidity();
          input.setCustomValidity("");
          return;
        }
        onValueChange(input.value);
      }}
    />
  );
}
