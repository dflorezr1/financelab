import { apiRequest } from "../../auth/apiClient.ts";
import type { AccountRecord } from "../shared/presentation/accountPresentation.ts";

export type AccountSummary = {
  workspace_id: string;
  currency_code: string;
  currency_minor_unit: number;
  assets: string;
  liabilities: string;
  net_worth: string;
  balances: {
    account_id: string;
    balance: string;
    has_opening_balance: boolean;
  }[];
};

export type AccountOverview = {
  accounts: AccountRecord[];
  summary: AccountSummary;
};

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
