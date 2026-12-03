import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { clearApiSession } from "../src/features/auth/apiClient.ts";
import { createCategory, loadCategories } from "../src/features/categories/categoriesApi.ts";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  clearApiSession();
});

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
  });
}

describe("categories API", () => {
  it("loads every page within the workspace and forwards cancellation", async () => {
    const calls: string[] = [];
    const signal = new AbortController().signal;
    globalThis.fetch = async (input, init) => {
      calls.push(String(input));
      assert.equal(init?.signal, signal);
      return jsonResponse(calls.length === 1
        ? Array.from({ length: 500 }, (_, id) => ({ id: String(id) }))
        : [{ id: "last" }]);
    };

    const categories = await loadCategories("workspace-1", signal);
    assert.equal(categories.length, 501);
    assert.equal(categories[500]?.id, "last");
    assert.deepEqual(calls, [
      "/api/v1/workspaces/workspace-1/categories?limit=500&offset=0",
      "/api/v1/workspaces/workspace-1/categories?limit=500&offset=500",
    ]);
  });

  it("creates a category with the existing body and CSRF protection", async () => {
    const calls: Array<{ path: string; init?: RequestInit }> = [];
    globalThis.fetch = async (input, init) => {
      calls.push({ path: String(input), init });
      return calls.length === 1
        ? jsonResponse({ csrf_token: "token" })
        : jsonResponse({ id: "category-1" });
    };

    await createCategory("workspace-1", "Food", "expense");
    assert.equal(calls[1]?.path, "/api/v1/workspaces/workspace-1/categories");
    assert.equal(calls[1]?.init?.method, "POST");
    assert.deepEqual(JSON.parse(String(calls[1]?.init?.body)), {
      name: "Food",
      kind: "expense",
    });
    assert.equal(new Headers(calls[1]?.init?.headers).get("X-CSRF-Token"), "token");
  });
});
