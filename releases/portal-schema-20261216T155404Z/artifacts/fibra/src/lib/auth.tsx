import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";

export type AuthUser = {
  id: string;
  email: string;
  username: string;
};

type AuthSession = { user: AuthUser | null };

type AuthState = {
  user: AuthUser | null;
  isLoaded: boolean;
  isSignedIn: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

async function authRequest(path: string, init?: RequestInit): Promise<AuthSession | null> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const response = await fetch(`/api/auth${path}`, {
    credentials: "include",
    ...init,
    headers,
  });
  if (response.status === 204) return null;
  const data = (await response.json().catch(() => null)) as
    | { user?: AuthUser | null; error?: string }
    | null;
  if (!response.ok) {
    throw new Error(data?.error || "Could not complete the request.");
  }
  return { user: data?.user ?? null };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const previousUserId = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    authRequest("/me")
      .then((session) => {
        if (active) setUser(session?.user ?? null);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setIsLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const userId = user?.id ?? null;
    if (previousUserId.current !== undefined && previousUserId.current !== userId) {
      queryClient.clear();
      try {
        window.localStorage.removeItem("fibra-active-workspace-id");
      } catch {
        // Storage may be disabled.
      }
    }
    previousUserId.current = userId;
  }, [queryClient, user?.id]);

  const signIn = useCallback(async (email: string, password: string) => {
    const session = await authRequest("/sign-in", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    queryClient.clear();
    setUser(session?.user ?? null);
    setIsLoaded(true);
  }, [queryClient]);

  const signUp = useCallback(async (email: string, username: string, password: string) => {
    const session = await authRequest("/sign-up", {
      method: "POST",
      body: JSON.stringify({ email, username, password }),
    });
    queryClient.clear();
    setUser(session?.user ?? null);
    setIsLoaded(true);
  }, [queryClient]);

  const signOut = useCallback(async () => {
    await authRequest("/sign-out", { method: "POST" });
    queryClient.clear();
    setUser(null);
  }, [queryClient]);

  const value = useMemo<AuthState>(
    () => ({
      user,
      isLoaded,
      isSignedIn: Boolean(user),
      signIn,
      signUp,
      signOut,
    }),
    [user, isLoaded, signIn, signUp, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
