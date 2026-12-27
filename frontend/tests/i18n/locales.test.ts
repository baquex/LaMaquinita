import { describe, expect, it } from "vitest";
import { detectLocale } from "../../src/i18n/config/locales";

describe("detectLocale", () => {
  it("prefers a supported stored locale", () => {
    expect(detectLocale("es-MX", ["en-US"])).toBe("es-MX");
  });
  it("ignores an unsupported stored locale", () => {
    expect(detectLocale("fr", ["es-419"])).toBe("es-MX");
  });
  it("maps any Spanish variant to es-MX", () => {
    expect(detectLocale(null, ["es"])).toBe("es-MX");
    expect(detectLocale(null, ["es-ES", "en"])).toBe("es-MX");
  });
  it("walks the browser preference list in order", () => {
    expect(detectLocale(null, ["fr-FR", "en-GB"])).toBe("en");
    expect(detectLocale(null, ["fr-FR", "es-AR"])).toBe("es-MX");
  });
  it("falls back to English when nothing matches", () => {
    expect(detectLocale(null, ["ja-JP", "de"])).toBe("en");
    expect(detectLocale(null, [])).toBe("en");
  });
});
