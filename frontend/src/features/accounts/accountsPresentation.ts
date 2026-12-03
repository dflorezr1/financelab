import type { AccountType } from "../../shared/utils/accountPresentation.ts";
import { formatExactMoney } from "../../shared/utils/accountPresentation.ts";
import type { Locale, TranslationKey } from "../../shared/i18nContext.ts";
import type { MovementTab } from "./accountsTypes.ts";

type AccountTypeSection = {
  type: AccountType;
  title:
    | "assetAccounts"
    | "liabilityAccounts"
    | "equityAccounts"
    | "incomeAccounts"
    | "expenseAccounts";
};

export const accountSections: AccountTypeSection[] = [
  { type: "asset", title: "assetAccounts" },
  { type: "liability", title: "liabilityAccounts" },
  { type: "equity", title: "equityAccounts" },
  { type: "income", title: "incomeAccounts" },
  { type: "expense", title: "expenseAccounts" },
];

export const movementTabs: { id: MovementTab; label: TranslationKey }[] = [
  { id: "all", label: "tabAll" },
  { id: "income", label: "tabIncome" },
  { id: "expense", label: "tabExpense" },
  { id: "transfer", label: "tabTransfer" },
];

export function movementMoney(
  value: string,
  signed: boolean,
  hidden: boolean,
  currencyCode: string,
  locale: Locale,
  minorUnit: number,
) {
  if (hidden) {
    return "••••";
  }
  const text = formatExactMoney(value, currencyCode, locale, minorUnit);
  return signed && !value.startsWith("-") && !/^0(\.0+)?$/.test(value)
    ? `+${text}`
    : text;
}

export function movementTone(value: string) {
  return value.startsWith("-") ? "negative" : "positive";
}

export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}
