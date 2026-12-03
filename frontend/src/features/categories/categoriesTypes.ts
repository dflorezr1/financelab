export type CategoryKind = "income" | "expense";

export type CategoryRecord = {
  id: string;
  workspace_id: string;
  name: string;
  kind: CategoryKind;
  archived: boolean;
  created_at: string;
  updated_at: string;
};

