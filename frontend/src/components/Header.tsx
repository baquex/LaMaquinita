import { Link } from "react-router-dom";
import { Trans } from "@lingui/react/macro";
import { LocaleSelector } from "./LocaleSelector";

export function Header() {
  return (
    <header className="site-header">
      <Link to="/" className="logo">
        <span className="logo-mark" aria-hidden="true">▮▮</span> La Maquinita
      </Link>
      <nav className="site-nav" aria-label="Main">
        <Link to="/">
          <Trans>Games</Trans>
        </Link>
        <LocaleSelector />
      </nav>
    </header>
  );
}
