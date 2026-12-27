import { useCallback, useEffect, useState } from "react";
import { ApiError } from "../services/api/errors";

export type AsyncState<T> =
  | { status: "loading" }
  | { status: "success"; data: T }
  | { status: "error"; error: ApiError };

export function useAsync<T>(fn: () => Promise<T>, deps: readonly unknown[]) {
  const [state, setState] = useState<AsyncState<T>>({ status: "loading" });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    fn().then(
      (data) => !cancelled && setState({ status: "success", data }),
      (e) => !cancelled && setState({ status: "error", error: e instanceof ApiError ? e : new ApiError("unknown", 0) }),
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  /** Replace loaded data (e.g. with a fresher server response) without refetching. */
  const setData = useCallback((data: T) => setState({ status: "success", data }), []);
  return { state, reload, setData };
}
