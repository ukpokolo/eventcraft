"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { usersApi } from "@/lib/api";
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
const SESSION_KEY = "eventcraft_session";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (raw) {
        setUser(JSON.parse(raw) as AuthSession);
      }
    } catch {
      localStorage.removeItem(SESSION_KEY);
    } finally {
      setLoading(false);
    }
  }, []);

  const login = useCallback(
    async ({ email, password }: LoginInput) => {
      const wasDemo = isDemo();
      endDemo();
      const matches = await usersApi.getByEmail(email);
      const found = matches.find((u) => u.password === password);

      if (!found) {
        throw new Error("Invalid email or password.");
      }

      const session: AuthSession = {
        id: found.id,
        firstName: found.firstName,
        lastName: found.lastName,
        email: found.email,
        role: found.role,
      };

      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      setUser(session);
      // A full load after the demo drops any sample data still cached.
      if (wasDemo) window.location.assign("/dashboard");
      else router.push("/dashboard");
    },
    [router]
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const wasDemo = isDemo();
      endDemo();
      const existing = await usersApi.getByEmail(input.email);
      if (existing.length > 0) {
        throw new Error("An account with this email already exists.");
      }

      const created = await usersApi.create(input);
      const session: AuthSession = {
        id: created.id,
        firstName: created.firstName,
        lastName: created.lastName,
        email: created.email,
        role: created.role,
      };

      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      setUser(session);
      if (wasDemo) window.location.assign("/dashboard");
      else router.push("/dashboard");
    },
    [router]
  );

  const logout = useCallback(() => {
    const wasDemo = isDemo();
    endDemo();
    localStorage.removeItem(SESSION_KEY);
    if (wasDemo) {
      window.location.assign("/login");
      return;
    }
    setUser(null);
    router.push("/login");
  }, [router]);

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
