import { Fragment, useCallback, useEffect, useMemo, useState } from "react";

import type { ReactNode } from "react";

import {
  ApiError,
  apiRequest,
  clearApiSession,
  markApiSessionActive,
  onSessionExpired,
} from "./apiClient.ts";

import { AuthContext } from "./authContext.ts";

import type { AuthContextValue, AuthUser } from "./authContext.ts";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthContextValue["status"]>("loading");

  const [user, setUser] = useState<AuthUser | null>(null);

  const [sessionExpired, setSessionExpired] = useState(false);

  const [sessionCheckFailed, setSessionCheckFailed] = useState(false);

  const clearAuthentication = useCallback((expired: boolean) => {
    clearApiSession();

    setUser(null);
    setStatus("unauthenticated");
    setSessionExpired(expired);
  }, []);

  useEffect(() => {
    return onSessionExpired(() => clearAuthentication(true));
  }, [clearAuthentication]);

  useEffect(() => {
    const controller = new AbortController();

    void apiRequest<AuthUser>("/auth/me", {
      signal: controller.signal,
    })
      .then((currentUser) => {
        if (controller.signal.aborted) {
          return;
        }

        markApiSessionActive();

        setUser(currentUser);
        setStatus("authenticated");
        setSessionCheckFailed(false);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }

        if (error instanceof ApiError && error.status === 401) {
          clearAuthentication(false);
          return;
        }

        setSessionCheckFailed(true);
        clearAuthentication(false);
      });

    return () => controller.abort();
  }, [clearAuthentication]);

  const login = useCallback(async (email: string, password: string) => {
    const currentUser = await apiRequest<AuthUser>("/auth/login", {
      method: "POST",
      body: { email, password },
    });

    markApiSessionActive();

    setUser(currentUser);
    setStatus("authenticated");
    setSessionExpired(false);
    setSessionCheckFailed(false);
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest<void>("/auth/logout", {
        method: "POST",
      });
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) {
        throw error;
      }
    }

    clearAuthentication(false);
  }, [clearAuthentication]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      sessionExpired,
      sessionCheckFailed,
      login,
      logout,
      clearSessionNotice: () => setSessionExpired(false),
    }),
    [status, user, sessionExpired, sessionCheckFailed, login, logout],
  );

  return (
    <AuthContext.Provider value={value}>
      <Fragment key={user?.id ?? "anonymous"}>{children}</Fragment>
    </AuthContext.Provider>
  );
}
