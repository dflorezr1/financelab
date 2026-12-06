export type CategoryKind = "INCOME" | "EXPENSE";

export type CategoryRecord = {
  id: string;
  name: string;
  type: CategoryKind;
  icon: string | null;
  color: string | null;
};
