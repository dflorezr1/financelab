import type { Locale } from "../i18nContext.ts";

export type AccountType = "asset" | "liability";

export type AccountRecord = {
  id: string;
  name: string;
  type: string;
  currency: string;
  icon: string | null;
  initial_balance: string;
  initial_balance_date: string;
  balance: string;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
};

export type DashboardAccountRow = {
  account: AccountRecord;
  balance: string;
};

export type AccountsByType = Record<AccountType, AccountRecord[]>;

export function groupAccountsByType(accounts: AccountRecord[]): AccountsByType {
  const grouped: AccountsByType = {
    asset: [],
    liability: [],
  };

  for (const account of accounts) {
    const type = account.type === "liability" ? "liability" : "asset";

    grouped[type].push(account);
  }

  return grouped;
}

export function hasAccounts(accounts: AccountsByType): boolean {
  return accounts.asset.length > 0 || accounts.liability.length > 0;
}

export function dashboardAccountRows(
  accounts: AccountRecord[],
): DashboardAccountRow[] {
  return accounts
    .filter((account) => !account.is_archived)
    .map((account) => ({
      account,
      balance: account.balance,
    }));
}

function roundAmount(value: string, minorUnit: number) {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value);
  if (!match) {
    throw new Error("The API returned an invalid decimal amount.");
  }
  if (!Number.isInteger(minorUnit) || minorUnit < 0 || minorUnit > 8) {
    throw new Error("The API returned an invalid currency precision.");
  }

  const [, sign, integer, fraction = ""] = match;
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
  return { sign, roundedInteger, roundedFraction };
}

export function formatInputAmount(value: string, locale: Locale): string {
  const { sign, roundedInteger, roundedFraction } = roundAmount(value, 2);
  return `${sign}${roundedInteger}${locale === "es" ? "," : "."}${roundedFraction}`;
}

export function formatExactMoney(
  value: string,
  currencyCode: string,
  locale: Locale,
  minorUnit = 2,
): string {
  const { sign, roundedInteger, roundedFraction } = roundAmount(value, minorUnit);
  const localeName = locale === "es" ? "es-ES" : "en-US";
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
  const decimalSeparator = template.find(
    (part) => part.type === "decimal",
  )?.value;

  let exactAmount = groupedInteger;
  if (minorUnit > 0) {
    if (!decimalSeparator) {
      throw new Error(
        "The browser does not support the selected number locale.",
      );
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
