import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import * as api from "../lib/api";

export interface AuthUser {
  id: string;
  name: string;
  role: string;
  email: string;
}

interface AuthCtx {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const C = createContext<AuthCtx>({} as AuthCtx);
export const useAuth = () => useContext(C);

export const ROLE_LABEL: Record<string, string> = {
  safety_officer: "Safety Officer",
  ehs_manager: "EHS Manager",
  plant_manager: "Plant Manager",
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!api.getToken()) {
        setLoading(false);
        return;
      }
      try {
        const me = await api.get<AuthUser>("/auth/me");
        if (!cancelled) setUser(me);
      } catch {
        api.setToken(null);
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const logout = useCallback(() => {
    api.setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    const onUnauthorized = () => logout();
    window.addEventListener("safesphere:unauthorized", onUnauthorized);
    return () => window.removeEventListener("safesphere:unauthorized", onUnauthorized);
  }, [logout]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.post<{ token: string; user: AuthUser }>("/auth/login", { email, password });
    api.setToken(res.token);
    setUser(res.user);
  }, []);

  return <C.Provider value={{ user, loading, login, logout }}>{children}</C.Provider>;
}
