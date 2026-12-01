import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import {
  apiRequest,
  clearApiSession,
  invalidateCsrfToken,
  markApiSessionActive,
  onSessionExpired,
} from "../src/features/auth/apiClient.ts";

const originalFetch = globalThis.fetch;
const unsubscribeCallbacks: Array<() => void> = [];

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function stubFetch(...responses: Response[]) {
  const requests: Array<{ input: RequestInfo | URL; init?: RequestInit }> = [];
  globalThis.fetch = async (input, init) => {
    requests.push({ input, init });
    const response = responses.shift();
    if (!response) {
      throw new Error("The test did not provide a response for this request.");
    }
    return response;
  };
  return requests;
}

afterEach(() => {
  globalThis.fetch = originalFetch;
  clearApiSession();
  unsubscribeCallbacks.splice(0).forEach((unsubscribe) => unsubscribe());
});

describe("API client", () => {
  it("includes the browser session cookie on requests", async () => {
    const requests = stubFetch(jsonResponse({ user: { id: "user-1" } }));

    await apiRequest<{ user: { id: string } }>("/auth/session");

    assert.equal(requests.length, 1);
    assert.equal(requests[0]?.input, "/api/v1/auth/session");
    assert.equal(requests[0]?.init?.credentials, "include");
  });

  it("loads a CSRF token before a mutation and sends it with JSON", async () => {
    const requests = stubFetch(
      jsonResponse({ csrf_token: "csrf-value" }),
      jsonResponse({ id: "workspace-1" }, 201),
    );

    await apiRequest<{ id: string }>("/workspaces", {
      body: { name: "Household" },
      method: "POST",
    });

    const request = requests[1];
    assert.equal(request?.input, "/api/v1/workspaces");
    assert.equal(request?.init?.credentials, "include");
    assert.equal(
      new Headers(request?.init?.headers).get("X-CSRF-Token"),
      "csrf-value",
    );
    assert.equal(
      new Headers(request?.init?.headers).get("Content-Type"),
      "application/json",
    );
    assert.equal(request?.init?.body, JSON.stringify({ name: "Household" }));
  });

  it("sends multipart uploads with CSRF without overriding the browser boundary", async () => {
    const requests = stubFetch(
      jsonResponse({ csrf_token: "csrf-value" }),
      jsonResponse({ id: "batch-1" }, 201),
    );
    const formData = new FormData();
    formData.append("account_id", "account-1");
    formData.append(
      "file",
      new Blob(["Date,Description,Amount\n2026-01-01,Synthetic,1.00"]),
      "synthetic.csv",
    );

    await apiRequest<{ id: string }>("/workspaces/workspace-1/bank-imports", {
      body: formData,
      headers: { "Idempotency-Key": "idempotency-1" },
      method: "POST",
    });

    const request = requests[1];
    assert.equal(request?.init?.body, formData);
    assert.equal(new Headers(request?.init?.headers).get("Content-Type"), null);
    assert.equal(
      new Headers(request?.init?.headers).get("X-CSRF-Token"),
      "csrf-value",
    );
    assert.equal(
      new Headers(request?.init?.headers).get("Idempotency-Key"),
      "idempotency-1",
    );
  });

  it("notifies the provider once when an established session expires", async () => {
    stubFetch(
      jsonResponse(
        {
          error: {
            code: "unauthenticated",
            message: "Authentication required.",
          },
        },
        401,
      ),
    );
    markApiSessionActive();
    const expired = { count: 0 };
    unsubscribeCallbacks.push(
      onSessionExpired(() => {
        expired.count += 1;
      }),
    );

    await assert.rejects(apiRequest("/workspaces"), { status: 401 });
    assert.equal(expired.count, 1);
  });

  it("does not treat an unauthenticated login response as session expiry", async () => {
    stubFetch(
      jsonResponse({ csrf_token: "csrf-value" }),
      jsonResponse(
        {
          error: {
            code: "unauthenticated",
            message: "Invalid credentials.",
          },
        },
        401,
      ),
    );
    const expired = { count: 0 };
    unsubscribeCallbacks.push(
      onSessionExpired(() => {
        expired.count += 1;
      }),
    );

    await assert.rejects(
      apiRequest("/auth/login", {
        body: { email: "user@example.test", password: "wrong" },
        method: "POST",
      }),
      { status: 401 },
    );
    assert.equal(expired.count, 0);
  });

  it("refreshes the CSRF token after login rotates its cookie", async () => {
    const requests = stubFetch(
      jsonResponse({ csrf_token: "pre-login-token" }),
      jsonResponse({ user: { id: "user-1" } }),
      jsonResponse({ csrf_token: "session-token" }),
      jsonResponse({ id: "workspace-1" }, 201),
    );

    await apiRequest("/auth/login", {
      body: { email: "user@example.test", password: "secret" },
      method: "POST",
    });
    invalidateCsrfToken();
    await apiRequest("/workspaces", {
      body: { name: "Household" },
      method: "POST",
    });

    assert.equal(requests[2]?.input, "/api/v1/auth/csrf");
    assert.equal(
      new Headers(requests[3]?.init?.headers).get("X-CSRF-Token"),
      "session-token",
    );
  });
});
