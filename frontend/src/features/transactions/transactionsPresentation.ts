import type {
  TransactionRecord,
  TransactionKind,
} from "./transactionsTypes.ts";

export const pageSize = 25;

export type EntryType = TransactionKind;

export type EntryFilters = {
  limit: number;
  offset: number;
  dateFrom: string;
  dateTo: string;
  accountId: string;
  categoryId: string;
  entryType: EntryType | "";
};

export function normalizeTransactionAmount(value: string): string {
  return value.trim().replace(",", ".");
}

export function buildEntriesQuery(filters: EntryFilters): string {
  const params = new URLSearchParams();

  params.set("limit", String(filters.limit));
  params.set("offset", String(filters.offset));

  if (filters.dateFrom) {
    params.set("date_from", filters.dateFrom);
  }

  if (filters.dateTo) {
    params.set("date_to", filters.dateTo);
  }

  if (filters.accountId) {
    params.set("account_id", filters.accountId);
  }

  if (filters.categoryId) {
    params.set("category_id", filters.categoryId);
  }

  if (filters.entryType) {
    params.set("transaction_type", filters.entryType.toUpperCase());
  }

  return params.toString();
}

export function movementIcon(transaction: TransactionRecord): TransactionKind {
  switch (transaction.type) {
    case "INCOME":
      return "income";

    case "EXPENSE":
      return "expense";

    case "TRANSFER":
      return "transfer";
  }
}

export function movementAmount(transaction: TransactionRecord): string {
  return transaction.amount;
}

export function signedMovementAmount(
  amount: string,
  kind: TransactionKind,
): string {
  const magnitude = amount.replace(/^-/, "");

  return kind === "expense" ? `-${magnitude}` : magnitude;
}
