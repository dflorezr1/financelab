export type MovementKind = "income" | "expense" | "transfer";

type MovementTransaction = {
  type: "INCOME" | "EXPENSE" | "TRANSFER";
  amount: string;
  source_account_id: string | null;
  target_account_id: string | null;
};

const scale = 8;

export function monthRange(month: string): { from: string; to: string } {
  const [year, monthNumber] = month.split("-").map(Number);
  const last = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return {
    from: `${month}-01`,
    to: `${month}-${String(last).padStart(2, "0")}`,
  };
}

export function shiftMonth(month: string, delta: number): string {
  const [year, monthNumber] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, monthNumber - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function movementKind(transaction: MovementTransaction): MovementKind {
  switch (transaction.type) {
    case "INCOME":
      return "income";

    case "EXPENSE":
      return "expense";

    case "TRANSFER":
      return "transfer";
  }
}

export function accountEffect(
  transaction: MovementTransaction,
  accountId: string,
): string {
  if (transaction.source_account_id === accountId) {
    return negate(transaction.amount);
  }

  if (transaction.target_account_id === accountId) {
    return transaction.amount;
  }

  return "0";
}

export function negate(value: string): string {
  return value.startsWith("-")
    ? value.slice(1)
    : value === "0"
      ? "0"
      : `-${value}`;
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
