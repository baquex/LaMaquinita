import type { ReactNode } from "react";
import { Trans } from "@lingui/react/macro";
import { useLingui } from "@lingui/react";
import type { AsyncState } from "../hooks/useAsync";
import { errorMessage } from "../i18n/errors";

interface Props<T> {
  state: AsyncState<T>;
  onRetry: () => void;
  children: (data: T) => ReactNode;
}

/** Shared loading / error / success rendering for API-backed views. */
export function AsyncView<T>({ state, onRetry, children }: Props<T>) {
  const { i18n } = useLingui();
  if (state.status === "loading") {
    return (
      <p className="status-line" role="status">
        <Trans>Loading…</Trans>
      </p>
    );
  }
  if (state.status === "error") {
    return (
      <div className="error-box" role="alert">
        <p>{i18n._(errorMessage(state.error.code))}</p>
        <button type="button" className="btn" onClick={onRetry}>
          <Trans>Try again</Trans>
        </button>
      </div>
    );
  }
  return <>{children(state.data)}</>;
}
