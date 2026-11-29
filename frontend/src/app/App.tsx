import { useCallback, useEffect, useState } from "react";

type ConnectionState = "checking" | "connected" | "unavailable";

type HealthResponse = {
  status: "ok";
};

function isHealthResponse(value: unknown): value is HealthResponse {
  return (
    typeof value === "object" &&
    value !== null &&
    "status" in value &&
    value.status === "ok"
  );
}

async function getBackendState(
  signal?: AbortSignal,
): Promise<ConnectionState | null> {
  try {
    const response = await fetch("/api/v1/health", { signal });
    if (!response.ok) {
      return "unavailable";
    }

    const result: unknown = await response.json();
    return isHealthResponse(result) ? "connected" : "unavailable";
  } catch {
    return signal?.aborted ? null : "unavailable";
  }
}

function App() {
  const [connection, setConnection] = useState<ConnectionState>("checking");

  const checkBackend = useCallback(async (signal?: AbortSignal) => {
    const state = await getBackendState(signal);
    if (state !== null) {
      setConnection(state);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void getBackendState(controller.signal).then((state) => {
      if (state !== null) {
        setConnection(state);
      }
    });
    return () => controller.abort();
  }, []);

  const message = {
    checking: "Comprobando conexión con el backend…",
    connected: "Backend conectado",
    unavailable: "Backend no disponible",
  }[connection];

  return (
    <main className="page">
      <section className="welcome" aria-labelledby="welcome-title">
        <p className="eyebrow">Plataforma modular de finanzas</p>
        <h1 id="welcome-title">FinanceLab</h1>
        <p className="intro">
          Un espacio para explorar análisis de inversiones e inteligencia
          financiera.
        </p>

        <div
          className={`connection connection--${connection}`}
          role="status"
          aria-live="polite"
        >
          <span className="connection__indicator" aria-hidden="true" />
          <span>{message}</span>
        </div>

        {connection === "unavailable" && (
          <button
            className="retry-button"
            onClick={() => {
              setConnection("checking");
              void checkBackend();
            }}
            type="button"
          >
            Volver a comprobar
          </button>
        )}
      </section>
      <footer>Entorno de desarrollo</footer>
    </main>
  );
}

export default App;
