const PING = "/presence";
const BYE = "/presence/bye";
const INTERVAL_MS = 5000;

/**
 * Heartbeat for the single-machine "play" stack (scripts/play.*): tells the server this tab is open, so the
 * launcher can shut the app down once the tab or browser is closed. Does nothing unless the build sets
 * VITE_PRESENCE_HEARTBEAT=true. Returns a stop function.
 */
export function startPresenceHeartbeat(
  base: string,
  enabled: boolean = import.meta.env.VITE_PRESENCE_HEARTBEAT === "true",
): () => void {
  if (!enabled || typeof window === "undefined") return () => undefined;

  const ping = () => void fetch(base + PING, { method: "POST", keepalive: true }).catch(() => undefined);
  // pagehide also fires on reload; the server waits a few seconds for the next heartbeat before treating it as closed.
  const bye = () => {
    if (!navigator.sendBeacon?.(base + BYE)) void fetch(base + BYE, { method: "POST", keepalive: true }).catch(() => undefined);
  };
  const onVisible = () => document.visibilityState === "visible" && ping();

  ping();
  const timer = window.setInterval(ping, INTERVAL_MS);
  window.addEventListener("pagehide", bye);
  window.addEventListener("pageshow", ping); // restored from the back/forward cache
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener("pagehide", bye);
    window.removeEventListener("pageshow", ping);
    document.removeEventListener("visibilitychange", onVisible);
  };
}
