import { Link } from "react-router-dom";
import { Trans } from "@lingui/react/macro";

export function NotFoundPage() {
  return (
    <main className="page">
      <h1 className="page-title">
        <Trans>Page not found</Trans>
      </h1>
      <Link to="/" className="btn">
        <Trans>Back to games</Trans>
      </Link>
    </main>
  );
}
