export type MovementKind = "income" | "expense" | "transfer";

type MovementPosting = {
  account_id: string;
  account_type: string;
  amount: string;
};

type MovementEntry = {
  reversal_of_id: string | null;
  postings: MovementPosting[];
};

const scale = 8;

export function monthRange(month: string): { from: string; to: string } {
  const [year, monthNumber] = month.split("-").map(Number);
  const last = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

export function shiftMonth(month: string, delta: number): string {
  const [year, monthNumber] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, monthNumber - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function movementKind(entry: MovementEntry): MovementKind {
  if (entry.reversal_of_id) {
    return "transfer";
  }
  if (entry.postings.some((posting) => posting.account_type === "income")) {
    return "income";
  }
  if (entry.postings.some((posting) => posting.account_type === "expense")) {
    return "expense";
  }
  return "transfer";
}

// Postings are debit-positive; liabilities are shown as the amount owed.
export function accountEffect(
  entry: MovementEntry,
  accountId: string,
): string {
  const posting = entry.postings.find((item) => item.account_id === accountId);
  if (!posting) {
    return "0";
  }
  return posting.account_type === "liability"
    ? negate(posting.amount)
    : posting.amount;
}

export function negate(value: string): string {
  return value.startsWith("-") ? value.slice(1) : value === "0" ? "0" : `-${value}`;
}

function toUnits(value: string): bigint {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value);
  if (!match) {
    throw new Error("Invalid decimal amount.");
  }
  const [, sign, integer, fraction = ""] = match;
  const units = BigInt(integer + fraction.padEnd(scale, "0").slice(0, scale));
  return sign ? -units : units;
}

function fromUnits(units: bigint): string {
  const sign = units < 0n ? "-" : "";
  const digits = (units < 0n ? -units : units)
    .toString()
    .padStart(scale + 1, "0");
  return `${sign}${digits.slice(0, -scale)}.${digits.slice(-scale)}`;
}

export function sumDecimals(values: string[]): string {
  return fromUnits(values.reduce((total, value) => total + toUnits(value), 0n));
}
