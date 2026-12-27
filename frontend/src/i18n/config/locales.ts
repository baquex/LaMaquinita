export const SOURCE_LOCALE = "en";

export interface LocaleInfo {
  code: string;
  /** Always shown in its own language so users can find it. */
  nativeName: string;
  /** Lowercased browser language tags that should resolve to this locale. */
  matches: (tag: string) => boolean;
}

// To add a language: add an entry here, add it to lingui.config.ts, run i18n:extract.
export const LOCALES: readonly LocaleInfo[] = [
  { code: "en", nativeName: "English", matches: (t) => t === "en" || t.startsWith("en-") },
  { code: "es-MX", nativeName: "Español (México)", matches: (t) => t === "es" || t.startsWith("es-") },
];

export const SUPPORTED_CODES = LOCALES.map((l) => l.code);
export const STORAGE_KEY = "lamaquinita.locale";

export function isSupported(code: string | null | undefined): code is string {
  return !!code && SUPPORTED_CODES.includes(code);
}

/** Saved choice → browser preference → English. */
export function detectLocale(stored: string | null, browserLanguages: readonly string[]): string {
  if (isSupported(stored)) return stored;
  for (const lang of browserLanguages) {
    const tag = lang.toLowerCase();
    const hit = LOCALES.find((l) => l.matches(tag));
    if (hit) return hit.code;
  }
  return SOURCE_LOCALE;
}
