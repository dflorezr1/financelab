import type { Locale } from "../../../shared/i18nContext.ts";

const goalPrecision = 2;
const decimalPattern = /^(-?)(\d+)(?:\.(\d+))?$/;
const goalPattern = /^(\d+)(?:\.(\d{0,2}))?$/;

function toMinorUnits(value: string): bigint {
  const match = decimalPattern.exec(value);
  if (!match) {
    throw new Error("The API returned an invalid decimal amount.");
  }

  const [, sign, integer, fraction = ""] = match;
  const scale = 10n ** BigInt(goalPrecision);
  const retained = fraction.slice(0, goalPrecision).padEnd(goalPrecision, "0");
  let amount = BigInt(integer ?? "0") * scale + BigInt(retained || "0");
  if (fraction[goalPrecision] !== undefined && fraction[goalPrecision] >= "5") {
    amount += 1n;
  }
  return sign === "-" ? -amount : amount;
}

function fromMinorUnits(value: bigint): string {
  const absolute = value < 0n ? -value : value;
  const sign = value < 0n ? "-" : "";
  const scale = 10n ** BigInt(goalPrecision);
  const integer = absolute / scale;
  const fraction = String(absolute % scale).padStart(goalPrecision, "0");
  return `${sign}${integer}.${fraction}`;
}

export function normalizeGoalTarget(value: string): string | null {
  const normalized = value.trim().replace(",", ".");
  const match = goalPattern.exec(normalized);
  if (!match) {
    return null;
  }

  const integer = (match[1] ?? "").replace(/^0+(?=\d)/, "");
  const fraction = (match[2] ?? "").padEnd(goalPrecision, "0");
  if (BigInt(integer || "0") * 100n + BigInt(fraction || "0") <= 0n) {
    return null;
  }
  return `${integer}.${fraction}`;
}

export function calculateGoalProgress(
  currentAmount: string,
  targetAmount: string,
  locale: Locale,
): {
  remaining: string;
  percentLabel: string;
  progressWidth: number;
} {
  const current = toMinorUnits(currentAmount);
  const target = toMinorUnits(targetAmount);
  if (target <= 0n) {
    throw new Error("The financial goal must be greater than zero.");
  }

  const percentTenths =
    current <= 0n ? 0n : (current * 1000n + target / 2n) / target;
  const boundedProgress = percentTenths > 1000n ? 1000n : percentTenths;
  const localeName = locale === "es" ? "es-ES" : "en-US";
  const decimalSeparator = new Intl.NumberFormat(localeName)
    .formatToParts(1.1)
    .find((part) => part.type === "decimal")?.value;
  if (!decimalSeparator) {
    throw new Error("The browser does not support the selected number locale.");
  }

  const percentInteger = new Intl.NumberFormat(localeName, {
    maximumFractionDigits: 0,
  }).format(percentTenths / 10n);

  return {
    remaining: fromMinorUnits(target > current ? target - current : 0n),
    percentLabel: `${percentInteger}${decimalSeparator}${percentTenths % 10n}%`,
    progressWidth: Number(boundedProgress) / 10,
  };
}
