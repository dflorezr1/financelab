import type { AccountRecord } from "../../shared/utils/accountPresentation.ts";

export type HomeBudget = {
  limit_amount: string;
  spent_amount: string;
  remaining_amount: string;
  progress: string | null;
};

export type HomeGoal = {
  id: string;
  name: string;
  target_amount: string;
  current_amount: string;
  remaining_amount: string;
  progress: string;
};

export type HomeData = {
  currency: string;
  net_worth: string;
  assets: string;
  liabilities: string;
  budget: HomeBudget;
  goals: HomeGoal[];
  accounts: AccountRecord[];
  has_other_currencies: boolean;
};
