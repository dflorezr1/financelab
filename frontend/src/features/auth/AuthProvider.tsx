import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import {
  ApiError,
  apiRequest,
  clearApiSession,
  invalidateCsrfToken,
  markApiSessionActive,
  onSessionExpired,
} from "./apiClient.ts";
import { AuthContext } from "./authContext.ts";
import type {
  AuthContextValue,
  AuthUser,
  Workspace,
} from "./authContext.ts";

type SessionResponse = {
  user: AuthUser;
};

async function readWorkspaces(signal?: AbortSignal) {
  return apiRequest<Workspace[]>("/workspaces", { signal });
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] =
    useState<AuthContextValue["status"]>("loading");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspacesLoading, setWorkspacesLoading] = useState(false);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(
    null,
  );
  const [sessionExpired, setSessionExpired] = useState(false);
  const [sessionCheckFailed, setSessionCheckFailed] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<ApiError | null>(null);

  const clearAuthentication = useCallback((expired: boolean) => {
    clearApiSession();
    setUser(null);
    setWorkspaces([]);
    setWorkspacesLoading(false);
    setActiveWorkspaceId(null);
    setWorkspaceError(null);
    setStatus("unauthenticated");
    setSessionExpired(expired);
  }, []);

  const refreshWorkspaces = useCallback(async (signal?: AbortSignal) => {
    setWorkspacesLoading(true);
    try {
      const nextWorkspaces = await readWorkspaces(signal);
      setWorkspaces(nextWorkspaces);
      setActiveWorkspaceId((current) =>
        current && nextWorkspaces.some(({ id }) => id === current)
          ? current
          : (nextWorkspaces[0]?.id ?? null),
      );
      setWorkspaceError(null);
    } catch (error) {
      if (signal?.aborted || (error instanceof ApiError && error.status === 401)) {
        return;
      }
      setWorkspaceError(
        error instanceof ApiError
          ? error
          : new ApiError("Workspace request failed.", 0, null),
      );
    } finally {
      if (!signal?.aborted) {
        setWorkspacesLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    return onSessionExpired(() => clearAuthentication(true));
  }, [clearAuthentication]);

  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<SessionResponse>("/auth/session", {
      signal: controller.signal,
    })
      .then(async ({ user: currentUser }) => {
        if (controller.signal.aborted) {
          return;
        }
        markApiSessionActive();
        setUser(currentUser);
        setStatus("authenticated");
        await refreshWorkspaces(controller.signal);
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
  }, [clearAuthentication, refreshWorkspaces]);

  const login = useCallback(
    async (email: string, password: string) => {
      const response = await apiRequest<SessionResponse>("/auth/login", {
        method: "POST",
        body: { email, password },
      });
      invalidateCsrfToken();
      markApiSessionActive();
      setUser(response.user);
      setStatus("authenticated");
      setSessionExpired(false);
      setSessionCheckFailed(false);
      await refreshWorkspaces();
    },
    [refreshWorkspaces],
  );

  const logout = useCallback(async () => {
    await apiRequest<void>("/auth/logout", { method: "POST" });
    clearAuthentication(false);
  }, [clearAuthentication]);

  const createWorkspace = useCallback(async (name: string) => {
    const workspace = await apiRequest<Workspace>("/workspaces", {
      method: "POST",
      body: { name },
    });
    setWorkspaces((current) => [...current, workspace]);
    setActiveWorkspaceId(workspace.id);
    setWorkspaceError(null);
    return workspace;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      workspaces,
      workspacesLoading,
      activeWorkspaceId,
      sessionExpired,
      sessionCheckFailed,
      workspaceError,
      login,
      logout,
      selectWorkspace: setActiveWorkspaceId,
      createWorkspace,
      clearSessionNotice: () => setSessionExpired(false),
    }),
    [
      status,
      user,
      workspaces,
      workspacesLoading,
      activeWorkspaceId,
      sessionExpired,
      sessionCheckFailed,
      workspaceError,
      login,
      logout,
      createWorkspace,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
