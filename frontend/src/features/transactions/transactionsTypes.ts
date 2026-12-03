import type { AccountRecord } from "../../shared/utils/accountPresentation.ts";

export type TransactionKind = "income" | "expense" | "transfer";

export type CategoryRecord = {
  id: string;
  workspace_id: string;
  name: string;
  kind: "income" | "expense";
  archived: boolean;
  created_at: string;
  updated_at: string;
};

export type PostingRecord = {
  id: string;
  account_id: string;
  account_type: AccountRecord["account_type"];
  category_id: string | null;
  currency_id: string;
  amount: string;
};

export type JournalEntryRecord = {
  id: string;
  workspace_id: string;
  effective_date: string;
  description: string;
  postings: PostingRecord[];
  reversal_of_id: string | null;
  has_reversal: boolean;
  opening_account_id: string | null;
  idempotency_key: string;
  created_at: string;
};

export type AccountSummary = {
  workspace_id: string;
  currency_code: string;
  currency_minor_unit: number;
  assets: string;
  liabilities: string;
  net_worth: string;
  balances: { account_id: string; balance: string; has_opening_balance: boolean }[];
};

export type LoadedData = {
  key: string;
  accounts: AccountRecord[];
  categories: CategoryRecord[];
  entries: JournalEntryRecord[];
  summary: AccountSummary;
};
