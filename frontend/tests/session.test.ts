import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiRequest } from "../src/services/api/client";
import { ApiError } from "../src/services/api/errors";
import { clearSession, ensureSession, getStoredToken } from "../src/services/api/session";
import { jsonResponse } from "./helpers";

const session = (token: string) => jsonResponse({ data: { session_id: "s", token } }, 201);

beforeEach(() => {
  localStorage.clear();
  clearSession();
});
afterEach(() => vi.restoreAllMocks());

describe("anonymous session", () => {
  it("creates one session for concurrent callers and stores the token", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(session("tok1"));
    const [a, b] = await Promise.all([ensureSession(), ensureSession()]);
    expect([a, b]).toEqual(["tok1", "tok1"]);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(getStoredToken()).toBe("tok1");
    await ensureSession();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("sends the bearer token on authenticated requests", async () => {
    localStorage.setItem("lamaquinita.session", "tok");
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({ data: 1 }));
    await apiRequest("/x", { auth: true });
    expect((spy.mock.calls[0][1]!.headers as Record<string, string>).Authorization).toBe("Bearer tok");
  });

  it("recovers once from a 401 by issuing a new session", async () => {
    localStorage.setItem("lamaquinita.session", "stale");
    const err = jsonResponse({ error: { code: "unauthorized", message_key: "e", details: {} } }, 401);
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(err)
      .mockResolvedValueOnce(session("fresh"))
      .mockResolvedValueOnce(jsonResponse({ data: "ok" }));
    await expect(apiRequest("/x", { auth: true })).resolves.toBe("ok");
    expect(spy).toHaveBeenCalledTimes(3);
    expect(getStoredToken()).toBe("fresh");
  });

  it("maps network failures and error bodies to ApiError", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new TypeError("x"));
    await expect(apiRequest("/x")).rejects.toMatchObject({ code: "network" });
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonResponse({ error: { code: "rate_limited", message_key: "e", details: {} } }, 429),
    );
    await expect(apiRequest("/x")).rejects.toBeInstanceOf(ApiError);
  });
});
