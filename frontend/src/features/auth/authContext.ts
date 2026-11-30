import { createContext } from "react";

import type { ApiError } from "./apiClient.ts";

export type AuthUser = {
  id: string;
  email: string;
  display_name: string | null;
  status: string;
};

export type Workspace = {
  id: string;
  name: string;
  status: string;
  role: string | null;
};

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export type AuthContextValue = {
  status: AuthStatus;
  user: AuthUser | null;
  workspaces: Workspace[];
  workspacesLoading: boolean;
  activeWorkspaceId: string | null;
  sessionExpired: boolean;
  sessionCheckFailed: boolean;
  workspaceError: ApiError | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  selectWorkspace: (workspaceId: string) => void;
  createWorkspace: (name: string) => Promise<Workspace>;
  clearSessionNotice: () => void;
};

export const AuthContext = createContext<AuthContextValue | null>(null);
