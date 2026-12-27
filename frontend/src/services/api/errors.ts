export class ApiError extends Error {
  constructor(
    /** Stable machine code, e.g. "not_found", "rate_limited", "network". */
    public readonly code: string,
    public readonly status: number,
    public readonly details: Record<string, unknown> = {},
  ) {
    super(code);
    this.name = "ApiError";
  }
}
