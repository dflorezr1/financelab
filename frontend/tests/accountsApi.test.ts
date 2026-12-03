import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { clearApiSession } from "../src/features/auth/apiClient.ts";
import {
  archiveAccount,
  createAccount,
  loadAccountMovements,
  recordOpeningBalance,
  updateAccount,
} from "../src/features/accounts/accountsApi.ts";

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

describe("accounts API", () => {
  it("preserves workspace-scoped mutation bodies and opening balance precision", async () => {
    const calls: { path: string; init: RequestInit | undefined }[] = [];
    globalThis.fetch = async (input, init) => {
      const path = String(input);
      if (path === "/api/v1/auth/csrf") return jsonResponse({ csrf_token: "token" });
      calls.push({ path, init });
      return jsonResponse({ id: "account-1" });
    };

    await createAccount("workspace-1", "Cash", " Bank ");
    await updateAccount("workspace-1", "account-1", "Cash", null);
    await recordOpeningBalance(
      "workspace-1",
      { account_id: "account-1", effective_date: "2026-02-01", amount: "12.34567890" },
      "key-1",
    );
    await archiveAccount("workspace-1", "account-1");

    assert.deepEqual(calls.map(({ path, init }) => [path, init?.method]), [
      ["/api/v1/workspaces/workspace-1/accounts", "POST"],
      ["/api/v1/workspaces/workspace-1/accounts/account-1", "PATCH"],
      ["/api/v1/workspaces/workspace-1/opening-balances", "POST"],
      ["/api/v1/workspaces/workspace-1/accounts/account-1/archive", "POST"],
    ]);
    assert.deepEqual(JSON.parse(String(calls[0]?.init?.body)), {
      name: "Cash", account_type: "asset", account_subtype: null, institution: "Bank",
    });
    assert.deepEqual(JSON.parse(String(calls[1]?.init?.body)), {
      name: "Cash", institution: null,
    });
    assert.equal(new Headers(calls[2]?.init?.headers).get("Idempotency-Key"), "key-1");
    assert.deepEqual(JSON.parse(String(calls[2]?.init?.body)), {
      account_id: "account-1", effective_date: "2026-02-01", amount: "12.34567890",
    });
  });

  it("requests only the selected account and month, passing through cancellation", async () => {
    const signal = new AbortController().signal;
    globalThis.fetch = async (input, init) => {
      const url = new URL(String(input), "http://localhost");
      assert.equal(url.pathname, "/api/v1/workspaces/workspace-2/entries");
      assert.deepEqual(Object.fromEntries(url.searchParams), {
        limit: "500", offset: "0", account_id: "account-2",
        date_from: "2024-02-01", date_to: "2024-02-29",
      });
      assert.equal(init?.signal, signal);
      return jsonResponse([{ id: "entry-1" }]);
    };
    const entries = await loadAccountMovements("workspace-2", "account-2", "2024-02", signal);
    assert.equal(entries[0]?.id, "entry-1");
  });
});
