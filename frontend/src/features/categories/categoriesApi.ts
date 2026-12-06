import { apiRequest } from "../auth/apiClient.ts";
import type { CategoryKind, CategoryRecord } from "./categoriesTypes.ts";

export function loadCategories(
  signal?: AbortSignal,
): Promise<CategoryRecord[]> {
  return apiRequest<CategoryRecord[]>("/categories", {
    signal,
  });
}

export function createCategory(
  name: string,
  type: CategoryKind,
): Promise<CategoryRecord> {
  return apiRequest<CategoryRecord>("/categories", {
    method: "POST",
    body: {
      name: name.trim(),
      type,
    },
  });
}
