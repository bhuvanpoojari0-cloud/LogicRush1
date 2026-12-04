import { onIdTokenChanged } from "firebase/auth";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { fetchCurrentUser, logoutFirebaseUser } from "../api/auth";
import {
  clearAuthSession,
  getAuthToken,
  getStoredUserJson,
  setAuthSession,
} from "../api/client";
import { getFirebaseAuth, isFirebaseConfigured } from "../firebase";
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
  const [isLoading, setIsLoading] = useState<boolean>(
    () => Boolean(getAuthToken()) && !parseStoredUser()
  );

  useEffect(() => {
    const currentToken = getAuthToken();
    const hasCachedUser = Boolean(parseStoredUser());
    if (!currentToken) {
      setIsLoading(false);
    } else {
      const controller = new AbortController();
      fetchCurrentUser(controller.signal)
        .then(async (verifiedUser) => {
          const activeToken =
            isFirebaseConfigured() && getFirebaseAuth().currentUser
              ? await getFirebaseAuth().currentUser!.getIdToken()
              : currentToken;
          setUser(verifiedUser);
          setToken((prev) => (prev === activeToken ? prev : activeToken));
          setAuthSession(activeToken, JSON.stringify(verifiedUser));
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") {
            return;
          }
          const msg = error instanceof Error ? error.message.toLowerCase() : "";
          const isAuthRejection =
            msg.includes("401") ||
            msg.includes("403") ||
            msg.includes("expired") ||
            msg.includes("invalid") ||
            msg.includes("not found") ||
            msg.includes("deactivated");
          if (!hasCachedUser || isAuthRejection) {
            clearAuthSession();
            setToken(null);
            setUser(null);
          }
        })
        .finally(() => {
          setIsLoading(false);
        });

      if (!isFirebaseConfigured()) {
        return () => controller.abort();
      }
    }

    if (!isFirebaseConfigured()) {
      return;
    }

    const fbAuth = getFirebaseAuth();
    const unsubscribe = onIdTokenChanged(fbAuth, async (fbUser) => {
      if (!fbUser) return;
      try {
        const freshToken = await fbUser.getIdToken();
        setToken((prev) => (prev === freshToken ? prev : freshToken));
        const stored = getStoredUserJson();
        if (stored) {
          setAuthSession(freshToken, stored);
        }
      } catch {
        // Keep current session state on transient token refresh failure
      }
    });

    return () => unsubscribe();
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
    void logoutFirebaseUser();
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
