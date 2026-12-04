import { apiRequest } from "../auth/apiClient.ts";
import type { AccountRecord } from "../../shared/utils/accountPresentation.ts";

import type { AccountOverview, AccountSummary, Entry } from "./accountsTypes.ts";
import { monthRange } from "../../shared/utils/accountMovements.ts";

export type { AccountOverview, AccountSummary } from "./accountsTypes.ts";

async function loadAccounts(
  workspaceId: string,
  signal: AbortSignal,
): Promise<AccountRecord[]> {
  const accounts: AccountRecord[] = [];
  let offset = 0;
  while (true) {
    const page = await apiRequest<AccountRecord[]>(
      `/workspaces/${workspaceId}/accounts?limit=500&offset=${offset}`,
      { signal },
    );
    accounts.push(...page);
    if (page.length < 500) {
      return accounts;
    }
    offset += page.length;
  }
}

export async function loadAccountOverview(
  workspaceId: string,
  signal: AbortSignal,
): Promise<AccountOverview> {
  const [accounts, summary] = await Promise.all([
    loadAccounts(workspaceId, signal),
    apiRequest<AccountSummary>(`/workspaces/${workspaceId}/accounts/summary`, {
      signal,
    }),
  ]);
  return { accounts, summary };
}

export function createAccount(workspaceId: string, name: string, institution: string) {
  return apiRequest<AccountRecord>(`/workspaces/${workspaceId}/accounts`, {
    method: "POST",
    body: { name, account_type: "asset", account_subtype: null, institution: institution.trim() || null },
  });
}

export function updateAccount(workspaceId: string, accountId: string, name: string, institution: string | null) {
  return apiRequest<AccountRecord>(`/workspaces/${workspaceId}/accounts/${accountId}`, {
    method: "PATCH",
    body: { name, institution },
  });
}

export function recordOpeningBalance(
  workspaceId: string,
  body: { account_id: string; effective_date: string; amount: string },
  idempotencyKey: string,
) {
  return apiRequest(`/workspaces/${workspaceId}/opening-balances`, {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body,
  });
}

export function archiveAccount(workspaceId: string, accountId: string) {
  return apiRequest(`/workspaces/${workspaceId}/accounts/${accountId}/archive`, { method: "POST" });
}

export function restoreAccount(workspaceId: string, accountId: string) {
  return apiRequest(`/workspaces/${workspaceId}/accounts/${accountId}/restore`, { method: "POST" });
}

export function loadAccountMovements(workspaceId: string, accountId: string, month: string, signal: AbortSignal) {
  const { from, to } = monthRange(month);
  const query = new URLSearchParams({
    limit: "500",
    offset: "0",
    account_id: accountId,
    date_from: from,
    date_to: to,
  });
  return apiRequest<Entry[]>(`/workspaces/${workspaceId}/entries?${query.toString()}`, { signal });
}
