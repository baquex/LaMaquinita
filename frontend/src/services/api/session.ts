import type { ApiEnvelope, SessionDto } from "../../types/api";
import { API_BASE } from "./config";
import { ApiError } from "./errors";

const KEY = "lamaquinita.session";

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function clearSession(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  inflight = null;
}

let inflight: Promise<string> | null = null;

/** Returns the stored anonymous token, creating a session on first use. Concurrent calls share one request. */
export function ensureSession(): Promise<string> {
  const existing = getStoredToken();
  if (existing) return Promise.resolve(existing);
  inflight ??= createSession().finally(() => {
    inflight = null;
  });
  return inflight;
}

async function createSession(): Promise<string> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/sessions`, { method: "POST", headers: { Accept: "application/json" } });
  } catch {
    throw new ApiError("network", 0);
  }
  if (!res.ok) throw new ApiError(res.status === 429 ? "rate_limited" : "server_error", res.status);
  const { data } = (await res.json()) as ApiEnvelope<SessionDto>;
  try {
    localStorage.setItem(KEY, data.token);
  } catch {
    /* works for this page load only */
  }
  return data.token;
}
