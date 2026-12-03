import type { Locale } from "../i18nContext.ts";
import { formatExactMoney } from "../utils/accountPresentation.ts";

export function MoneyAmount({
  value,
  currencyCode,
  locale,
  minorUnit,
  hidden = false,
}: {
  value: string;
  currencyCode: string;
  locale: Locale;
  minorUnit: number;
  hidden?: boolean;
}) {
  return hidden ? "••••" : formatExactMoney(value, currencyCode, locale, minorUnit);
}
