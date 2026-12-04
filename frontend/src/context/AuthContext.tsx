import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { fetchCurrentUser } from "../api/auth";
import {
  clearAuthSession,
  getAuthToken,
  getStoredUserJson,
  setAuthSession,
} from "../api/client";
import type { AuthenticatedUser, AuthTokenResponse } from "../types/auth";

interface AuthContextValue {
  user: AuthenticatedUser | null;
  token: string | null;
  isLoading: boolean;
  setSession: (response: AuthTokenResponse) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function parseStoredUser(): AuthenticatedUser | null {
  try {
    const raw = getStoredUserJson();
    if (!raw) return null;
    return JSON.parse(raw) as AuthenticatedUser;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => getAuthToken());
  const [user, setUser] = useState<AuthenticatedUser | null>(() =>
    parseStoredUser()
  );
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(getAuthToken()));

  useEffect(() => {
    const currentToken = getAuthToken();
    if (!currentToken) {
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    fetchCurrentUser(controller.signal)
      .then((verifiedUser) => {
        setUser(verifiedUser);
        setAuthSession(currentToken, JSON.stringify(verifiedUser));
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        clearAuthSession();
        setToken(null);
        setUser(null);
      })
      .finally(() => {
        setIsLoading(false);
      });

    return () => controller.abort();
  }, []);

  const setSession = useCallback((response: AuthTokenResponse) => {
    setAuthSession(response.access_token, JSON.stringify(response.user));
    setToken(response.access_token);
    setUser(response.user);
  }, []);

  const logout = useCallback(() => {
    clearAuthSession();
    setToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, token, isLoading, setSession, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
