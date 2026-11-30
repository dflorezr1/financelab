import type { Locale } from "../../shared/i18nContext.ts";

export type AccountType =
  | "asset"
  | "liability"
  | "equity"
  | "income"
  | "expense";

export type AccountSubtype =
  | "cash"
  | "checking"
  | "savings"
  | "brokerage"
  | "credit_card"
  | "loan"
  | "mortgage"
  | "opening_balance"
  | "other";

export type AccountRecord = {
  id: string;
  workspace_id: string;
  name: string;
  account_type: AccountType;
  account_subtype: AccountSubtype | null;
  institution: string | null;
  currency_id: string;
  archived: boolean;
  created_at: string;
  updated_at: string;
};

export type AccountsByType = Record<AccountType, AccountRecord[]>;

const accountTypes: AccountType[] = [
  "asset",
  "liability",
  "equity",
  "income",
  "expense",
];

export function groupAccountsByType(
  accounts: AccountRecord[],
): AccountsByType {
  const grouped: AccountsByType = {
    asset: [],
    liability: [],
    equity: [],
    income: [],
    expense: [],
  };
  for (const account of accounts) {
    if (account.account_subtype !== "opening_balance") {
      grouped[account.account_type].push(account);
    }
  }
  return grouped;
}

export function hasAccounts(accounts: AccountsByType): boolean {
  return accountTypes.some((type) => accounts[type].length > 0);
}

export function canManageAccounts(role: string | null): boolean {
  return role === "OWNER" || role === "EDITOR";
}

export function formatExactMoney(
  value: string,
  currencyCode: string,
  locale: Locale,
): string {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value);
  if (!match) {
    throw new Error("The API returned an invalid decimal amount.");
  }

  const [, sign, integer, fraction] = match;
  const localeName = locale === "es" ? "es-ES" : "en-US";
  const groupedInteger = new Intl.NumberFormat(localeName, {
    maximumFractionDigits: 0,
  }).format(BigInt(integer ?? "0"));
  const decimalSeparator = new Intl.NumberFormat(localeName)
    .formatToParts(1.1)
    .find((part) => part.type === "decimal")?.value;

  if (fraction && !decimalSeparator) {
    throw new Error("The browser does not support the selected number locale.");
  }

  return `${currencyCode} ${sign}${groupedInteger}${
    fraction ? `${decimalSeparator}${fraction}` : ""
  }`;
}
