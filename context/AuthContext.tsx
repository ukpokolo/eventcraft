"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { authApi, SESSION_KEY } from "@/lib/api";
import { demoUser, endDemo, isDemo, startDemo } from "@/lib/demo";
import type { AuthSession, LoginInput, RegisterInput } from "@/types";

interface AuthContextValue {
  user: AuthSession | null;
  loading: boolean;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => void;
  tryDemo: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let stored: AuthSession | null = null;
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (raw) stored = JSON.parse(raw) as AuthSession;
    } catch {
      localStorage.removeItem(SESSION_KEY);
    }

    if (!stored || isDemo()) {
      setUser(stored);
      setLoading(false);
      return;
    }

    // What the browser remembers is only for display. The server decides
    // whether the session is still good.
    setUser(stored);
    authApi
      .me()
      .then((response) => {
        if (response.status === 401) {
          localStorage.removeItem(SESSION_KEY);
          setUser(null);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  // A full page load after signing in or out drops everything cached for
  // whoever used this tab before.
  const enter = useCallback((session: AuthSession) => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    window.location.assign("/dashboard");
  }, []);

  const login = useCallback(
    async (input: LoginInput) => {
      endDemo();
      enter(await authApi.login(input));
    },
    [enter]
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      endDemo();
      enter(await authApi.register(input));
    },
    [enter]
  );

  const logout = useCallback(async () => {
    const wasDemo = isDemo();
    endDemo();
    localStorage.removeItem(SESSION_KEY);
    if (!wasDemo) await authApi.logout().catch(() => {});
    window.location.assign("/login");
  }, []);

  const tryDemo = useCallback(() => {
    startDemo();
    localStorage.setItem(SESSION_KEY, JSON.stringify(demoUser));
    window.location.assign("/dashboard");
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, tryDemo }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return ctx;
}
