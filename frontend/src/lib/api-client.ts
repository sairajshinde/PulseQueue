import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import type { ApiResponse, AuthSession } from "../types/api";

const API_BASE_URL = import.meta.env.VITE_API_URL || "/api";

let accessToken: string | null = null;
let onFailure: (() => void) | null = null;
let onRefresh: ((s: AuthSession) => void) | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function registerAuthCallbacks(cbs: {
  onFailure: () => void;
  onRefresh: (s: AuthSession) => void;
}) {
  onFailure = cbs.onFailure;
  onRefresh = cbs.onRefresh;
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: { "Content-Type": "application/json" },
});

const refreshClient = axios.create({ baseURL: API_BASE_URL, withCredentials: true });

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (accessToken && config.headers) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

let isRefreshing = false;
let queue: Array<{ resolve: (t: string) => void; reject: (e: unknown) => void }> = [];

function flush(error: unknown, token: string | null) {
  for (const w of queue) {
    if (error || !token) w.reject(error);
    else w.resolve(token);
  }
  queue = [];
}

apiClient.interceptors.response.use(
  (r) => r,
  async (error: AxiosError<{ message?: string }>) => {
    const req = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    const url = req?.url ?? "";
    if (
      !req ||
      req._retry ||
      error.response?.status !== 401 ||
      url.includes("/auth/login") ||
      url.includes("/auth/signup") ||
      url.includes("/auth/refresh") ||
      url.includes("/auth/logout")
    ) {
      return Promise.reject(error);
    }

    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        queue.push({
          resolve: (token) => {
            req.headers.Authorization = `Bearer ${token}`;
            resolve(apiClient(req));
          },
          reject,
        });
      });
    }

    req._retry = true;
    isRefreshing = true;
    try {
      const { data } = await refreshClient.post<ApiResponse<AuthSession>>("/auth/refresh");
      setAccessToken(data.data.accessToken);
      onRefresh?.(data.data);
      flush(null, data.data.accessToken);
      req.headers.Authorization = `Bearer ${data.data.accessToken}`;
      return apiClient(req);
    } catch (refreshErr) {
      setAccessToken(null);
      flush(refreshErr, null);
      onFailure?.();
      return Promise.reject(refreshErr);
    } finally {
      isRefreshing = false;
    }
  }
);

export function extractErrorMessage(err: unknown, fallback = "Request failed"): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { message?: string; details?: Record<string, string[]> } | undefined;
    if (data?.details) {
      const first = Object.entries(data.details).find(([, msgs]) => msgs?.length);
      if (first) return `${first[0]}: ${first[1][0]}`;
    }
    if (data?.message) return data.message;
  }
  return err instanceof Error ? err.message : fallback;
}

