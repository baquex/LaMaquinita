import { i18n } from "@lingui/core";
import { SOURCE_LOCALE, STORAGE_KEY, detectLocale, isSupported } from "./config/locales";

const catalogs = import.meta.glob<{ messages: Record<string, string> }>("./locales/*/messages.po");

/** Loads a catalog on demand and switches the active locale at runtime. */
export async function activateLocale(code: string): Promise<void> {
  const locale = isSupported(code) ? code : SOURCE_LOCALE;
  const loader = catalogs[`./locales/${locale}/messages.po`];
  const { messages } = await loader();
  i18n.load(locale, messages);
  i18n.activate(locale);
  document.documentElement.lang = locale;
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    /* storage unavailable (private mode): selection just won't persist */
  }
}

export function initialLocale(): string {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
  return detectLocale(stored, navigator.languages?.length ? navigator.languages : [navigator.language]);
}

export { i18n };
