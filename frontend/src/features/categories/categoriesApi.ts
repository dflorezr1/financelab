import { apiRequest } from "../auth/apiClient.ts";
import type { CategoryKind, CategoryRecord } from "./categoriesTypes.ts";

export async function loadCategories(
  workspaceId: string,
  signal: AbortSignal,
): Promise<CategoryRecord[]> {
  const categories: CategoryRecord[] = [];
  let offset = 0;
  while (true) {
    const page = await apiRequest<CategoryRecord[]>(
      `/workspaces/${workspaceId}/categories?limit=500&offset=${offset}`,
      { signal },
    );
    categories.push(...page);
    if (page.length < 500) {
      return categories;
    }
    offset += page.length;
  }
}

export function createCategory(
  workspaceId: string,
  name: string,
  kind: CategoryKind,
): Promise<CategoryRecord> {
  return apiRequest<CategoryRecord>(`/workspaces/${workspaceId}/categories`, {
    method: "POST",
    body: { name, kind },
  });
}
