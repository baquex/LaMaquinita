import { defineConfig } from "@lingui/cli";
import { formatter } from "@lingui/format-po";

// Add a locale here AND in src/i18n/config/locales.ts; no other code changes needed.
export default defineConfig({
  sourceLocale: "en",
  locales: ["en", "es-MX"],
  fallbackLocales: { default: "en" },
  catalogs: [
    {
      path: "<rootDir>/src/i18n/locales/{locale}/messages",
      include: ["src"],
    },
  ],
  format: formatter({ lineNumbers: false }),
});
