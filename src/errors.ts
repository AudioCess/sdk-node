export type AudioCessErrorCode =
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "quota_exceeded"
  | "rate_limited"
  | "validation_error"
  | "server_error"
  | "network_error"
  | "timeout"
  | "unknown";

export class AudioCessError extends Error {
  readonly code: AudioCessErrorCode;
  readonly status: number;
  readonly requestId?: string;
  readonly body?: unknown;

  constructor(opts: {
    message: string;
    code: AudioCessErrorCode;
    status?: number;
    requestId?: string;
    body?: unknown;
  }) {
    super(opts.message);
    this.name = "AudioCessError";
    this.code = opts.code;
    this.status = opts.status ?? 0;
    this.requestId = opts.requestId;
    this.body = opts.body;
  }
}

export function codeFromStatus(status: number, body?: any): AudioCessErrorCode {
  if (body && typeof body === "object" && typeof body.code === "string") {
    const c = body.code as AudioCessErrorCode;
    return c;
  }
  if (status === 401) return "unauthorized";
  if (status === 403) {
    const msg = typeof body?.error === "string" ? body.error.toLowerCase() : "";
    if (msg.includes("quota")) return "quota_exceeded";
    return "forbidden";
  }
  if (status === 404) return "not_found";
  if (status === 429) return "rate_limited";
  if (status === 400 || status === 422) return "validation_error";
  if (status >= 500) return "server_error";
  return "unknown";
}
