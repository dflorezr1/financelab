const API_ROOT = "/api/v1";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(message: string, status: number, code: string | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

type ApiRequestInit = Omit<RequestInit, "body"> & {
  body?: unknown;
};

let sessionActive = false;
let sessionVersion = 0;

const sessionExpiredListeners = new Set<() => void>();

function getCsrfToken(): string | null {
  const cookie = document.cookie
    .split("; ")
    .find((item) => item.startsWith("financelab_csrf="));

  return cookie?.slice("financelab_csrf=".length) ?? null;
}

async function responseError(response: Response): Promise<ApiError> {
  const payload = await response.json().catch(() => null);

  const message =
    typeof payload?.detail === "string"
      ? payload.detail
      : (payload?.error?.message ??
        `Request failed with status ${response.status}`);

  return new ApiError(message, response.status, payload?.error?.code ?? null);
}

function notifySessionExpired() {
  if (!sessionActive) {
    return;
  }

  clearApiSession();

  sessionExpiredListeners.forEach((listener) => listener());
}

export function markApiSessionActive() {
  sessionActive = true;
  sessionVersion++;
}

export function clearApiSession() {
  sessionActive = false;
  sessionVersion++;
}

export function onSessionExpired(listener: () => void) {
  sessionExpiredListeners.add(listener);

  return () => {
    sessionExpiredListeners.delete(listener);
  };
}

export async function apiRequest<T>(
  path: string,
  init: ApiRequestInit = {},
): Promise<T> {
  const requestSessionVersion = sessionVersion;
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);

  headers.set("Accept", "application/json");

  const body = init.body !== undefined ? JSON.stringify(init.body) : undefined;

  if (body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  const requiresCsrf =
    ["POST", "PUT", "PATCH", "DELETE"].includes(method) &&
    path !== "/auth/login";

  if (requiresCsrf) {
    const csrfToken = getCsrfToken();

    if (csrfToken) {
      headers.set("X-CSRF-Token", csrfToken);
    }
  }

  const response = await fetch(`${API_ROOT}${path}`, {
    ...init,
    method,
    headers,
    body,
    credentials: "include",
    cache: "no-store",
  });

  if (!response.ok) {
    const error = await responseError(response);

    if (
      error.status === 401 &&
      path !== "/auth/login" &&
      requestSessionVersion === sessionVersion
    ) {
      notifySessionExpired();
    }

    throw error;
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
