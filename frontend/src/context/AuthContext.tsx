import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { apiClient, registerAuthCallbacks, setAccessToken } from "../lib/api-client";
import type { ApiResponse, AuthSession, User } from "../types/api";

interface AuthCtx {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<User>;
  signup: (payload: { name: string; email: string; password: string; role: "operator" | "viewer"; team?: string }) => Promise<User>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthCtx | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const clear = useCallback(() => {
    setAccessToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    registerAuthCallbacks({
      onFailure: clear,
      onRefresh: (s) => {
        setAccessToken(s.accessToken);
        setUser(s.user);
      },
    });
    apiClient
      .post<ApiResponse<AuthSession>>("/auth/refresh")
      .then(({ data }) => {
        setAccessToken(data.data.accessToken);
        setUser(data.data.user);
      })
      .catch(clear)
      .finally(() => setIsLoading(false));
  }, [clear]);

  const login = useCallback(async (email: string, password: string) => {
    const { data } = await apiClient.post<ApiResponse<AuthSession>>("/auth/login", { email, password });
    setAccessToken(data.data.accessToken);
    setUser(data.data.user);
    return data.data.user;
  }, []);

  const signup = useCallback(
    async (payload: { name: string; email: string; password: string; role: "operator" | "viewer"; team?: string }) => {
      const { data } = await apiClient.post<ApiResponse<AuthSession>>("/auth/signup", payload);
      setAccessToken(data.data.accessToken);
      setUser(data.data.user);
      return data.data.user;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await apiClient.post("/auth/logout");
    } finally {
      clear();
    }
  }, [clear]);

  return (
    <AuthContext.Provider value={{ user, isLoading, login, signup, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

