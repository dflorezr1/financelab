import type { AccountRecord } from "../../shared/utils/accountPresentation.ts";

export type AccountCreate = {
  name: string;
  type: string;
  currency: string;
  icon?: string | null;
  initial_balance: string;
  initial_balance_date: string;
};

export type AccountUpdate = {
  name: string;
  icon: string | null;
};

export type AccountSummary = {
  currency_code: string;
  currency_minor_unit: number;
  assets: string;
  liabilities: string;
  net_worth: string;
  balances: {
    account_id: string;
    balance: string;
  }[];
};

export type AccountOverview = {
  accounts: AccountRecord[];
  summary: AccountSummary;
};

export type LoadedAccounts = {
  refreshKey: number;
  accounts: AccountRecord[];
  summary: AccountSummary | null;
  error: string | null;
};

export type AccountFormMode =
  | { kind: "create" }
  | { kind: "edit"; account: AccountRecord };

export type Transaction = {
  id: string;
  type: "INCOME" | "EXPENSE" | "TRANSFER";
  amount: string;
  source_account_id: string | null;
  target_account_id: string | null;
  category_id: string | null;
  description: string | null;
  date: string;
  created_at: string;
  updated_at: string;
};

export type MovementTab = "all" | "income" | "expense" | "transfer";

export type AccountMovementRow = {
  transaction: Transaction;
  kind: Exclude<MovementTab, "all">;
  amount: string;
};
