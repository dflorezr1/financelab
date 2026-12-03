import type { JournalEntryRecord } from "./transactionsTypes.ts";

export const pageSize = 25;

export type EntryType =
  | "income"
  | "expense"
  | "transfer"
  | "opening_balance"
  | "reversal";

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
  return value.replace(",", ".");
}

export function buildEntriesQuery(filters: EntryFilters): string {
  const params = new URLSearchParams();
  params.set("limit", String(filters.limit));
  params.set("offset", String(filters.offset));
  if (filters.dateFrom) params.set("date_from", filters.dateFrom);
  if (filters.dateTo) params.set("date_to", filters.dateTo);
  if (filters.accountId) params.set("account_id", filters.accountId);
  if (filters.categoryId) params.set("category_id", filters.categoryId);
  if (filters.entryType) params.set("entry_type", filters.entryType);
  return params.toString();
}

export function movementIcon(
  entry: JournalEntryRecord,
): "income" | "expense" | "transfer" {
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

export function movementAmount(entry: JournalEntryRecord): string {
  const posting =
    entry.postings.find(
      (item) =>
        item.account_type === "income" || item.account_type === "expense",
    ) ??
    entry.postings.find(
      (item) =>
        item.account_type === "asset" || item.account_type === "liability",
    );
  return posting?.amount.replace(/^-/, "") ?? "0";
}

export function signedMovementAmount(
  amount: string,
  kind: "income" | "expense" | "transfer",
): string {
  const magnitude = amount.replace(/^-/, "");
  return kind === "expense" ? `-${magnitude}` : magnitude;
}
