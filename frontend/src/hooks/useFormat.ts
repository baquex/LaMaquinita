import { useMemo } from "react";
import { useLingui } from "@lingui/react";

/** Locale-aware formatting for numbers, scores and dates. */
export function useFormat() {
  const { i18n } = useLingui();
  const locale = i18n.locale;
  return useMemo(() => {
    const num = new Intl.NumberFormat(locale);
    const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
    const dateTime = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
    return {
      number: (n: number) => num.format(n),
      score: (n: number) => num.format(n),
      date: (d: Date | string) => date.format(new Date(d)),
      dateTime: (d: Date | string) => dateTime.format(new Date(d)),
    };
  }, [locale]);
}
