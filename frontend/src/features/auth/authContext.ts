import { createContext } from "react";

export type AuthUser = {
  id: string;
  email: string;
  name: string | null;
  base_currency: string;
};

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export type AuthContextValue = {
  status: AuthStatus;
  user: AuthUser | null;
  sessionExpired: boolean;
  sessionCheckFailed: boolean;

  login: (email: string, password: string) => Promise<void>;

  logout: () => Promise<void>;

  clearSessionNotice: () => void;
};

export const AuthContext = createContext<AuthContextValue | null>(null);
