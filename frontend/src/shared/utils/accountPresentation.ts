import type { Locale } from "../i18nContext.ts";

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
  is_internal: boolean;
  archived: boolean;
  created_at: string;
  updated_at: string;
};

export type DashboardAccountRow = {
  account: AccountRecord;
  balance: string;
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

export function dashboardAccountRows(
  accounts: AccountRecord[],
  balances: { account_id: string; balance: string }[],
): DashboardAccountRow[] {
  const balanceByAccountId = new Map(
    balances.map(({ account_id, balance }) => [account_id, balance]),
  );
  return accounts
    .filter(
      (account) =>
        !account.archived &&
        !account.is_internal &&
        account.account_type !== "liability" &&
        account.account_subtype !== "opening_balance",
    )
    .map((account) => ({
      account,
      balance: balanceByAccountId.get(account.id) ?? "0",
    }));
}

export function canManageAccounts(role: string | null): boolean {
  return role === "OWNER" || role === "EDITOR";
}

export function canRecordOpeningBalance(
  account: AccountRecord,
  canEdit: boolean,
  hasOpeningBalance: boolean,
): boolean {
  return (
    canEdit &&
    !account.archived &&
    account.account_subtype !== "opening_balance" &&
    (account.account_type === "asset" || account.account_type === "liability") &&
    !hasOpeningBalance
  );
}

export function formatExactMoney(
  value: string,
  currencyCode: string,
  locale: Locale,
  minorUnit = 2,
): string {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value);
  if (!match) {
    throw new Error("The API returned an invalid decimal amount.");
  }
  if (!Number.isInteger(minorUnit) || minorUnit < 0 || minorUnit > 8) {
    throw new Error("The API returned an invalid currency precision.");
  }

  const [, sign, integer, fraction = ""] = match;
  const localeName = locale === "es" ? "es-ES" : "en-US";
  const retainedFraction = fraction.slice(0, minorUnit).padEnd(minorUnit, "0");
  const discardedFraction = fraction.slice(minorUnit);
  let roundedInteger = BigInt(integer ?? "0");
  let roundedFraction = retainedFraction;
  if (discardedFraction[0] !== undefined && discardedFraction[0] >= "5") {
    const scaledAmount =
      roundedInteger * 10n ** BigInt(minorUnit) +
      BigInt(roundedFraction || "0") +
      1n;
    const scale = 10n ** BigInt(minorUnit);
    roundedInteger = scaledAmount / scale;
    roundedFraction =
      minorUnit === 0
        ? ""
        : String(scaledAmount % scale).padStart(minorUnit, "0");
  }
  const numberFormat = new Intl.NumberFormat(localeName, {
    style: "currency",
    currency: currencyCode,
    minimumFractionDigits: minorUnit,
    maximumFractionDigits: minorUnit,
  });
  const template = numberFormat.formatToParts(sign === "-" ? -1.1 : 1.1);
  const groupedInteger = new Intl.NumberFormat(localeName, {
    maximumFractionDigits: 0,
  }).format(roundedInteger);
  const decimalSeparator = template
    .find((part) => part.type === "decimal")?.value;

  let exactAmount = groupedInteger;
  if (minorUnit > 0) {
    if (!decimalSeparator) {
      throw new Error("The browser does not support the selected number locale.");
    }
    exactAmount += `${decimalSeparator}${roundedFraction}`;
  }

  let insertedAmount = false;
  return template
    .map((part) => {
      if (part.type === "integer") {
        if (insertedAmount) {
          return "";
        }
        insertedAmount = true;
        return exactAmount;
      }
      if (
        part.type === "group" ||
        part.type === "decimal" ||
        part.type === "fraction"
      ) {
        return "";
      }
      return part.value;
    })
    .join("");
}
