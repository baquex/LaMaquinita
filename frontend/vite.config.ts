import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { lingui } from "@lingui/vite-plugin";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [react(), lingui({ macroTransform: true })],
    server: {
      port: 5173,
      proxy: {
        // Same-origin API in dev: no CORS needed.
        "/api": env.VITE_API_PROXY_TARGET || "http://localhost:3000",
      },
    },
    test: {
      globals: true,
      environment: "jsdom",
      setupFiles: ["./tests/setup.ts"],
      include: ["tests/**/*.test.{ts,tsx}", "src/**/*.test.{ts,tsx}"],
    },
  };
});
