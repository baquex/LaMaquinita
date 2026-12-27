import type { ApiEnvelope, ApiErrorBody } from "../../types/api";
import { API_BASE } from "./config";
import { ApiError } from "./errors";
import { clearSession, ensureSession } from "./session";

interface RequestOptions {
  method?: "GET" | "POST";
  body?: unknown;
  /** Attach the anonymous session token (creating the session if needed). */
  auth?: boolean;
}

async function send(path: string, opts: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (opts.auth) headers.Authorization = `Bearer ${await ensureSession()}`;
  try {
    return await fetch(`${API_BASE}${path}`, {
      method: opts.method ?? "GET",
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
  } catch {
    throw new ApiError("network", 0);
  }
}

export async function apiRequest<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  let res = await send(path, opts);
  if (res.status === 401 && opts.auth) {
    // Stale/unknown token: start a fresh anonymous session once.
    clearSession();
    res = await send(path, opts);
  }
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    /* non-JSON body */
  }
  if (!res.ok) {
    const err = (json as ApiErrorBody | null)?.error;
    throw new ApiError(err?.code ?? "server_error", res.status, (err?.details as Record<string, unknown>) ?? {});
  }
  return (json as ApiEnvelope<T>).data;
}
