import { apiRequest } from "../auth/apiClient.ts";
import { loadAccountOverview } from "../accounts/accountsApi.ts";
import { loadCategories } from "../categories/categoriesApi.ts";

import type {
  TransactionRecord,
  TransactionCreate,
  TransactionUpdate,
} from "./transactionsTypes.ts";

export async function loadTransactions(query: string, signal: AbortSignal) {
  const params = new URLSearchParams(query);
  const pageSize = 200;
  params.set("limit", String(pageSize));

  async function loadMatches() {
    const transactions: TransactionRecord[] = [];
    let offset = 0;
    let page: TransactionRecord[];

    do {
      params.set("offset", String(offset));
      page = await apiRequest<TransactionRecord[]>(`/transactions?${params}`, { signal });
      transactions.push(...page);
      offset += page.length;
    } while (page.length === pageSize);

    return transactions;
  }

  const [overview, categories, transactions] = await Promise.all([
    loadAccountOverview(signal),
    loadCategories(signal),
    loadMatches(),
  ]);

  return {
    accounts: overview.accounts,
    summary: overview.summary,
    categories,
    transactions,
  };
}

export function updateTransaction(
  transactionId: string,
  data: TransactionUpdate,
): Promise<TransactionRecord> {
  return apiRequest<TransactionRecord>(`/transactions/${transactionId}`, {
    method: "PUT",
    body: data,
  });
}

export function deleteTransaction(transactionId: string): Promise<void> {
  return apiRequest<void>(`/transactions/${transactionId}`, {
    method: "DELETE",
  });
}

export function postTransaction(
  data: TransactionCreate,
): Promise<TransactionRecord> {
  return apiRequest<TransactionRecord>("/transactions", {
    method: "POST",
    body: data,
  });
}
