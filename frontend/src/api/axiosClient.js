import axios from "axios";

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:4000/api"
).replace(/\/+$/, "");

const NO_REFRESH_PATHS = [
  "/auth/login",
  "/auth/demo-login",
  "/auth/refresh",
  "/auth/logout",
];

let refreshPromise = null;
let authEpoch = 0;
let isDemoSessionActive = false;
let onSessionExpired = null;

export const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

export function configureAuthInterceptor({ onExpired } = {}) {
  onSessionExpired = onExpired || null;
}

export function setDemoSessionMode(active) {
  isDemoSessionActive = Boolean(active);
}

export function getAuthEpoch() {
  return authEpoch;
}

/**
 * Call whenever the auth session explicitly changes (login, logout, password
 * change). Any refresh request started under an older epoch will be ignored
 * so stale responses cannot overwrite a newer session or replay after logout.
 */
export function advanceAuthEpoch() {
  authEpoch += 1;
  refreshPromise = null;
  return authEpoch;
}

function shouldSkipRefresh(requestConfig) {
  if (!requestConfig || requestConfig._retry || requestConfig._skipAuthRefresh) {
    return true;
  }
  const url = requestConfig.url || "";
  return NO_REFRESH_PATHS.some((path) => url.includes(path));
}

function startSingleFlightRefresh(epochAtFailure) {
  if (!refreshPromise) {
    refreshPromise = axiosClient
      .post("/auth/refresh", {}, { _skipAuthRefresh: true })
      .then((response) => {
        if (epochAtFailure !== authEpoch) {
          throw new Error("Session changed during token refresh");
        }
        return response;
      })
      .finally(() => {
        if (epochAtFailure === authEpoch) {
          refreshPromise = null;
        }
      });
  }
  return refreshPromise;
}

axiosClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error.response?.status;
    const originalRequest = error.config;

    // Never refresh on 403 authorization failures or excluded auth endpoints.
    if (status !== 401 || shouldSkipRefresh(originalRequest)) {
      return Promise.reject(error);
    }

    // Demo sessions are access-only (no refresh token cookie), so expire
    // immediately on 401 without issuing a doomed /auth/refresh request.
    if (isDemoSessionActive) {
      isDemoSessionActive = false;
      onSessionExpired?.(error);
      return Promise.reject(error);
    }

    const epochAtFailure = authEpoch;
    originalRequest._retry = true;

    try {
      await startSingleFlightRefresh(epochAtFailure);

      if (epochAtFailure !== authEpoch) {
        return Promise.reject(error);
      }

      return axiosClient(originalRequest);
    } catch (refreshError) {
      // Only expire the session if no newer login/logout superseded this refresh.
      if (epochAtFailure === authEpoch) {
        const refreshStatus = refreshError?.response?.status;
        if (refreshStatus === 401 || refreshStatus === 403) {
          onSessionExpired?.(refreshError);
        }
      }
      return Promise.reject(refreshError);
    }
  }
);
