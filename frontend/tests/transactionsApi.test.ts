import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { clearApiSession } from "../src/features/auth/apiClient.ts";
import { loadTransactions, postTransaction } from "../src/features/transactions/transactionsApi.ts";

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

describe("transaction API", () => {
  it("loads every account page alongside workspace-scoped entries, categories and summary", async () => {
    const calls: string[] = [];
    const signal = new AbortController().signal;
    globalThis.fetch = async (input, init) => {
      const path = String(input);
      calls.push(path);
      assert.equal(init?.signal, signal);
      if (path.endsWith("/accounts?limit=500&offset=0")) {
        return jsonResponse(Array.from({ length: 500 }, (_, id) => ({ id })));
      }
      if (path.endsWith("/accounts?limit=500&offset=500")) {
        return jsonResponse([{ id: 500 }]);
      }
      if (path.endsWith("/categories?limit=500&offset=0")) return jsonResponse([]);
      if (path.endsWith("/entries?limit=26&offset=25")) return jsonResponse([{ id: "entry" }]);
      if (path.endsWith("/accounts/summary")) return jsonResponse({ currency_code: "EUR" });
      throw new Error(`Unexpected request: ${path}`);
    };

    const [accounts, categories, entries, summary] = await loadTransactions(
      "workspace-1", "limit=26&offset=25", signal,
    );
    assert.equal(accounts.length, 501);
    assert.equal(categories.length, 0);
    assert.equal(entries[0]?.id, "entry");
    assert.equal(summary.currency_code, "EUR");
    assert.equal(calls.length, 5);
    assert.ok(calls.every((path) => path.startsWith("/api/v1/workspaces/workspace-1/")));
  });

  it("preserves the idempotency key and exact amount on submission", async () => {
    const requests: RequestInit[] = [];
    globalThis.fetch = async (input, init) => {
      if (String(input) === "/api/v1/auth/csrf") return jsonResponse({ csrf_token: "token" });
      assert.equal(String(input), "/api/v1/workspaces/workspace-1/expenses");
      if (init) requests.push(init);
      return jsonResponse({ id: "entry" });
    };

    await postTransaction(
      "/workspaces/workspace-1/expenses", { amount: "12.005" }, "key-1",
    );
    const request = requests[0];
    assert.equal(request?.method, "POST");
    assert.equal(new Headers(request?.headers).get("Idempotency-Key"), "key-1");
    assert.equal(request?.body, JSON.stringify({ amount: "12.005" }));
  });
});
