import { apiRequest } from "../auth/apiClient.ts";
import type { AccountRecord } from "../../shared/utils/accountPresentation.ts";
import type { AccountSummary, CategoryRecord, JournalEntryRecord } from "./transactionsTypes.ts";

async function loadPages<T>(path: string, signal: AbortSignal): Promise<T[]> {
  const records: T[] = [];
  let offset = 0;
  while (true) {
    const page = await apiRequest<T[]>(`${path}?limit=500&offset=${offset}`, {
      signal,
    });
    records.push(...page);
    if (page.length < 500) {
      return records;
    }
    offset += page.length;
  }
}

export function loadTransactions(workspaceId: string, query: string, signal: AbortSignal) {
  const base = `/workspaces/${workspaceId}`;
  return Promise.all([
    loadPages<AccountRecord>(`${base}/accounts`, signal),
    loadPages<CategoryRecord>(`${base}/categories`, signal),
    apiRequest<JournalEntryRecord[]>(`${base}/entries?${query}`, { signal }),
    apiRequest<AccountSummary>(`${base}/accounts/summary`, { signal }),
  ]);
}

export function postTransaction(
  path: string,
  body: Record<string, string | null>,
  idempotencyKey: string,
) {
  return apiRequest<JournalEntryRecord>(path, {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body,
  });
}
