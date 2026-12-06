import { apiRequest } from "../auth/apiClient.ts";
import { loadAccountOverview } from "../accounts/accountsApi.ts";
import { loadCategories } from "../categories/categoriesApi.ts";

import type {
  TransactionRecord,
  TransactionCreate,
} from "./transactionsTypes.ts";

export async function loadTransactions(query: string, signal: AbortSignal) {
  const [overview, categories, transactions] = await Promise.all([
    loadAccountOverview(signal),
    loadCategories(signal),
    apiRequest<TransactionRecord[]>(`/transactions?${query}`, { signal }),
  ]);

  return {
    accounts: overview.accounts,
    summary: overview.summary,
    categories,
    transactions,
  };
}

export function postTransaction(
  data: TransactionCreate,
): Promise<TransactionRecord> {
  return apiRequest<TransactionRecord>("/transactions", {
    method: "POST",
    body: data,
  });
}
