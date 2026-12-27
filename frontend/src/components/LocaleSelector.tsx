import { useLingui } from "@lingui/react/macro";
import { LOCALES } from "../i18n/config/locales";
import { activateLocale } from "../i18n";

export function LocaleSelector() {
  const { t, i18n } = useLingui();
  return (
    <label className="locale-select">
      <select
        value={i18n.locale}
        onChange={(e) => void activateLocale(e.target.value)}
        aria-label={t`Language`}
      >
        {LOCALES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.nativeName}
          </option>
        ))}
      </select>
    </label>
  );
}
