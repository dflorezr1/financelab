import { useEffect, useState } from "react";

export type BackendStatus = "checking" | "connected" | "unavailable";

function isHealthy(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    "status" in value &&
    value.status === "ok"
  );
}

async function checkBackend(signal: AbortSignal): Promise<BackendStatus | null> {
  try {
    const response = await fetch("/api/v1/health", { signal });
    if (!response.ok) {
      return "unavailable";
    }

    const body: unknown = await response.json();
    return isHealthy(body) ? "connected" : "unavailable";
  } catch {
    return signal.aborted ? null : "unavailable";
  }
}

export function useBackendStatus(): BackendStatus {
  const [status, setStatus] = useState<BackendStatus>("checking");

  useEffect(() => {
    const controller = new AbortController();
    void checkBackend(controller.signal).then((nextStatus) => {
      if (nextStatus !== null) {
        setStatus(nextStatus);
      }
    });

    return () => controller.abort();
  }, []);

  return status;
}
