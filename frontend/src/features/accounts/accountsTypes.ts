import type { AccountRecord } from "../../shared/utils/accountPresentation.ts";
import type { MovementKind } from "../../shared/utils/accountMovements.ts";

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

export type LoadedAccounts = {
  refreshKey: number;
  accounts: AccountRecord[];
  summary: AccountSummary | null;
  error: string | null;
};

export type AccountFormMode =
  | { kind: "create" }
  | { kind: "edit"; account: AccountRecord }
  | { kind: "opening"; account: AccountRecord };

export type Entry = {
  id: string;
  effective_date: string;
  description: string;
  reversal_of_id: string | null;
  postings: {
    id: string;
    account_id: string;
    account_type: string;
    amount: string;
  }[];
};

export type MovementTab = "all" | MovementKind;

export type AccountMovementRow = {
  entry: Entry;
  kind: MovementKind;
  amount: string;
};
