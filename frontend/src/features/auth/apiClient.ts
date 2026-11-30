const API_ROOT = "/api/v1";

type ApiErrorPayload = {
  error?: {
    code?: string;
    message?: string;
  };
};

export class ApiError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(
    message: string,
    status: number,
    code: string | null,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

type ApiRequestInit = Omit<RequestInit, "body"> & {
  body?: unknown;
};

let csrfToken: string | null = null;
let csrfRequest: Promise<string> | null = null;
let sessionActive = false;
const sessionExpiredListeners = new Set<() => void>();

function isApiErrorPayload(value: unknown): value is ApiErrorPayload {
  return typeof value === "object" && value !== null && "error" in value;
}

async function responseError(response: Response): Promise<ApiError> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  const error = isApiErrorPayload(payload) ? payload.error : undefined;
  return new ApiError(
    error?.message ?? `Request failed with status ${response.status}`,
    response.status,
    error?.code ?? null,
  );
}

async function fetchCsrfToken(signal?: AbortSignal): Promise<string> {
  const response = await fetch(`${API_ROOT}/auth/csrf`, {
    credentials: "include",
    headers: { Accept: "application/json" },
    signal,
  });
  if (!response.ok) {
    throw await responseError(response);
  }

  const payload: unknown = await response.json();
  if (
    typeof payload !== "object" ||
    payload === null ||
    !("csrf_token" in payload) ||
    typeof payload.csrf_token !== "string"
  ) {
    throw new Error("The API returned an invalid CSRF token response.");
  }
  return payload.csrf_token;
}

async function getCsrfToken(signal?: AbortSignal): Promise<string> {
  if (csrfToken) {
    return csrfToken;
  }
  if (!csrfRequest) {
    csrfRequest = fetchCsrfToken(signal)
      .then((token) => {
        csrfToken = token;
        return token;
      })
      .finally(() => {
        csrfRequest = null;
      });
  }
  return csrfRequest;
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
}

export function invalidateCsrfToken() {
  csrfToken = null;
  csrfRequest = null;
}

export function clearApiSession() {
  sessionActive = false;
  invalidateCsrfToken();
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
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  let body: BodyInit | undefined;

  if (init.body !== undefined) {
    if (
      typeof init.body === "string" ||
      init.body instanceof Blob ||
      init.body instanceof FormData ||
      init.body instanceof URLSearchParams
    ) {
      body = init.body;
    } else {
      body = JSON.stringify(init.body);
      headers.set("Content-Type", "application/json");
    }
  }

  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    headers.set("X-CSRF-Token", await getCsrfToken(init.signal ?? undefined));
  }

  const response = await fetch(`${API_ROOT}${path}`, {
    ...init,
    body,
    credentials: "include",
    headers,
    method,
  });

  if (!response.ok) {
    const error = await responseError(response);
    if (error.status === 401) {
      notifySessionExpired();
    }
    throw error;
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}
