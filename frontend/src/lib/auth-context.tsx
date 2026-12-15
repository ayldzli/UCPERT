"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import * as api from "@/lib/api";
import type { User } from "@/lib/types";

interface AuthContextValue {
  user: User | null;
  /** True until the stored token (if any) has been checked with GET /auth/me. */
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  /** Permanently deletes the account (password confirms), then leaves for the home page. */
  deleteAccount: (password: string) => Promise<void>;
  /** Re-reads the current user, e.g. right after registering. */
  refresh: () => Promise<User | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async (): Promise<User | null> => {
    if (!api.getToken()) {
      setUser(null);
      return null;
    }
    try {
      // Silent: an expired token must not bounce someone off a public page such as /register.
      // Protected pages are sent to /login by <RequireAuth> once `user` is null.
      const current = await api.me({ silent: true });
      setUser(current);
      return current;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  // On mount: if a token is stored, find out who it belongs to.
  useEffect(() => {
    let active = true;
    (async () => {
      await refresh();
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [refresh]);

  // A 401 anywhere (except the login call) ends the session.
  useEffect(() => {
    api.onUnauthorized(() => {
      setUser(null);
      router.push("/login");
    });
    return () => api.onUnauthorized(null);
  }, [router]);

  const login = useCallback(async (email: string, password: string): Promise<User> => {
    await api.login(email, password);
    const current = await api.me();
    setUser(current);
    return current;
  }, []);

  const logout = useCallback(async () => {
    await api.logout();
    setUser(null);
    router.push("/login");
  }, [router]);

  const deleteAccount = useCallback(
    async (password: string) => {
      await api.deleteAccount(password); // throws on 403 / 429; clears the token on 204
      setUser(null);
      router.push("/");
    },
    [router],
  );

  const value = useMemo(
    () => ({ user, loading, login, logout, deleteAccount, refresh }),
    [user, loading, login, logout, deleteAccount, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>.");
  return ctx;
}
