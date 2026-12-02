import { accountEffect, negate, sumDecimals } from "./accountMovements.ts";
import type { AccountRecord } from "./accountPresentation.ts";

export const safeInstitution = "Caja fuerte";

export function isSafeAccount(account: AccountRecord): boolean {
  return account.institution === safeInstitution;
}

export function isSafeCashAccount(account: AccountRecord): boolean {
  return account.account_subtype === "cash";
}

export function safeMovementAmount(
  entry: {
    reversal_of_id: string | null;
    postings: {
      account_id: string;
      account_type: string;
      amount: string;
    }[];
  },
  accountIds: string[],
): string {
  return sumDecimals(accountIds.map((accountId) => accountEffect(entry, accountId)));
}

function parseScaled(value: string): bigint | null {
  const match = /^(\d+)(?:[.,](\d{1,8}))?$/.exec(value.trim());
  if (!match) {
    return null;
  }
  return BigInt(match[1] + (match[2] ?? "").padEnd(8, "0"));
}

// grams x price per gram, rounded half up to cents.
export function goldValue(grams: string, pricePerGram: string): string | null {
  const g = parseScaled(grams);
  const p = parseScaled(pricePerGram);
  if (g === null || p === null) {
    return null;
  }
  const cents = (g * p + 5n * 10n ** 13n) / 10n ** 14n;
  const digits = cents.toString().padStart(3, "0");
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

export function decimalDifference(target: string, current: string): string {
  return sumDecimals([target, negate(current)]);
}
