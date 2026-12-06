import { apiRequest } from "../auth/apiClient.ts";

import type { AccountRecord } from "../../shared/utils/accountPresentation.ts";

import type {
  AccountCreate,
  AccountUpdate,
  AccountOverview,
  Transaction,
} from "./accountsTypes.ts";

export type { AccountOverview, AccountSummary } from "./accountsTypes.ts";

type HomeData = {
  currency: string;
  net_worth: string;
  assets: string;
  liabilities: string;
  accounts: AccountRecord[];
};

export function loadAccounts(signal?: AbortSignal) {
  return apiRequest<AccountRecord[]>("/accounts", {
    signal,
  });
}

export async function loadAccountOverview(
  signal: AbortSignal,
): Promise<AccountOverview> {
  const data = await apiRequest<HomeData>("/home", {
    signal,
  });

  return {
    accounts: data.accounts,
    summary: {
      currency_code: data.currency,
      currency_minor_unit:
        new Intl.NumberFormat("es", {
          style: "currency",
          currency: data.currency,
        }).resolvedOptions().maximumFractionDigits ?? 2,

      assets: data.assets,
      liabilities: data.liabilities,
      net_worth: data.net_worth,

      balances: data.accounts.map((account) => ({
        account_id: account.id,
        balance: account.balance,
      })),
    },
  };
}

export function createAccount(data: AccountCreate) {
  return apiRequest<AccountRecord>("/accounts", {
    method: "POST",
    body: data,
  });
}

export function updateAccount(accountId: string, data: AccountUpdate) {
  return apiRequest<AccountRecord>(`/accounts/${accountId}`, {
    method: "PUT",
    body: data,
  });
}

export function archiveAccount(accountId: string) {
  return apiRequest<AccountRecord>(`/accounts/${accountId}/archive`, {
    method: "POST",
  });
}

export async function loadAccountMovements(
  accountId: string,
  month: string,
  signal: AbortSignal,
): Promise<Transaction[]> {
  const transactions: Transaction[] = [];
  const limit = 200;
  let offset = 0;

  while (true) {
    const query = new URLSearchParams({
      account_id: accountId,
      limit: String(limit),
      offset: String(offset),
    });

    const page = await apiRequest<Transaction[]>(`/transactions?${query}`, {
      signal,
    });

    transactions.push(
      ...page.filter((item) => item.date.startsWith(month.slice(0, 7))),
    );

    if (page.length < limit) {
      return transactions;
    }

    offset += page.length;
  }
}
