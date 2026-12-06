import type { AccountRecord } from "../../shared/utils/accountPresentation.ts";

import type { CategoryRecord } from "../categories/categoriesTypes.ts";

import type { AccountSummary } from "../accounts/accountsTypes.ts";

export type { CategoryRecord, AccountSummary };

export type TransactionKind = "income" | "expense" | "transfer";

export type TransactionType = "INCOME" | "EXPENSE" | "TRANSFER";

export type TransactionRecord = {
  id: string;
  type: TransactionType;
  amount: string;
  source_account_id: string | null;
  target_account_id: string | null;
  category_id: string | null;
  description: string | null;
  date: string;
  created_at: string;
  updated_at: string;
};

export type TransactionCreate = {
  type: TransactionType;
  amount: string;
  source_account_id: string | null;
  target_account_id: string | null;
  category_id: string | null;
  description: string | null;
  date: string;
};

export type TransactionUpdate = Pick<
  TransactionCreate,
  "amount" | "category_id" | "description" | "date"
>;

export type LoadedData = {
  key: string;
  accounts: AccountRecord[];
  categories: CategoryRecord[];
  transactions: TransactionRecord[];
  summary: AccountSummary;
};
