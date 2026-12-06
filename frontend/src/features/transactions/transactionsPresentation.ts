import type {
  TransactionRecord,
  TransactionKind,
} from "./transactionsTypes.ts";

export type EntryType = TransactionKind;
export type TransactionSort = "newest" | "oldest";

export type EntryFilters = {
  month: string;
  dateFrom: string;
  dateTo: string;
  accountId: string;
  categoryId: string;
  entryType: EntryType | "";
  search: string;
  sort: TransactionSort;
};

export function normalizeTransactionAmount(value: string): string {
  return value.trim().replace(",", ".");
}

export function buildEntriesQuery(filters: EntryFilters): string {
  const params = new URLSearchParams();
  const search = filters.search.trim();

  if (!search) {
    params.set("month", filters.month);
  }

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

  if (search) {
    params.set("search", search);
  }

  if (filters.sort !== "newest") {
    params.set("sort", filters.sort);
  }

  return params.toString();
}

export function groupTransactionsByDate(transactions: TransactionRecord[]) {
  const groups: { date: string; transactions: TransactionRecord[] }[] = [];

  for (const transaction of transactions) {
    let group = groups[groups.length - 1];
    if (!group || group.date !== transaction.date) {
      group = { date: transaction.date, transactions: [] };
      groups.push(group);
    }
    group.transactions.push(transaction);
  }

  return groups;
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
