/** Same-origin `/api` by default (Vite proxy in dev). Override for split-origin deployments. */
export const API_BASE: string = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "/api";
