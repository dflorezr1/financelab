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
