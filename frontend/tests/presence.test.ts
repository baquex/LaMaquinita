import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startPresenceHeartbeat } from "../src/services/presence";

describe("presence heartbeat", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let beacon: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    beacon = vi.fn(() => true);
    vi.stubGlobal("fetch", fetchMock);
    Object.defineProperty(navigator, "sendBeacon", { value: beacon, configurable: true });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("does nothing when disabled", () => {
    const stop = startPresenceHeartbeat("/api", false);
    vi.advanceTimersByTime(20_000);
    expect(fetchMock).not.toHaveBeenCalled();
    stop();
  });

  it("pings at once and every 5 seconds, and says bye when the page is hidden for good", () => {
    const stop = startPresenceHeartbeat("/api", true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("/api/presence", expect.objectContaining({ method: "POST" }));
    vi.advanceTimersByTime(10_000);
    expect(fetchMock).toHaveBeenCalledTimes(3);

    window.dispatchEvent(new Event("pagehide"));
    expect(beacon).toHaveBeenCalledWith("/api/presence/bye");

    stop();
    vi.advanceTimersByTime(20_000);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("falls back to fetch for the bye when sendBeacon is refused", () => {
    beacon.mockReturnValue(false);
    const stop = startPresenceHeartbeat("/api", true);
    fetchMock.mockClear();
    window.dispatchEvent(new Event("pagehide"));
    expect(fetchMock).toHaveBeenCalledWith("/api/presence/bye", expect.objectContaining({ method: "POST" }));
    stop();
  });
});
