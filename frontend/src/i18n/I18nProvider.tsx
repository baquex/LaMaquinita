import { useEffect, useState, type ReactNode } from "react";
import { I18nProvider as LinguiProvider } from "@lingui/react";
import { activateLocale, i18n, initialLocale } from "./index";

/** Renders children once the first catalog is loaded; switching later is instant, no remount. */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    activateLocale(initialLocale()).then(() => !cancelled && setReady(true));
    return () => {
      cancelled = true;
    };
  }, []);

  if (!ready) return null;
  return <LinguiProvider i18n={i18n}>{children}</LinguiProvider>;
}
