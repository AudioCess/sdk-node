import { AudioCessError, codeFromStatus } from "./errors.js";

export interface TransportOptions {
  apiKey: string;
  baseUrl: string;
  fetch: typeof fetch;
  timeoutMs: number;
  maxRetries: number;
  userAgent: string;
  onRateLimit?: (info: RateLimitInfo) => void;
}

export interface RateLimitInfo {
  limit?: number;
  remaining?: number;
  resetAt?: Date;
  retryAfterMs?: number;
}

export interface RequestOptions {
  method?: string;
  path: string;
  query?: Record<string, string | number | boolean | undefined | null>;
  json?: unknown;
  body?: BodyInit;
  headers?: Record<string, string>;
  /** If true, return the raw Response (used by download). */
  raw?: boolean;
  /** Per-request signal. */
  signal?: AbortSignal;
}

export class Transport {
  constructor(private readonly opts: TransportOptions) {}

  private parseRateLimit(res: Response): RateLimitInfo {
    const limit = res.headers.get("x-ratelimit-limit");
    const remaining = res.headers.get("x-ratelimit-remaining");
    const reset = res.headers.get("x-ratelimit-reset");
    const retryAfter = res.headers.get("retry-after");
    let retryAfterMs: number | undefined;
    if (retryAfter) {
      const n = Number(retryAfter);
      if (!Number.isNaN(n)) retryAfterMs = n * 1000;
      else {
        const d = Date.parse(retryAfter);
        if (!Number.isNaN(d)) retryAfterMs = Math.max(0, d - Date.now());
      }
    }
    let resetAt: Date | undefined;
    if (reset) {
      const n = Number(reset);
      if (!Number.isNaN(n)) resetAt = new Date(n * 1000);
    }
    return {
      limit: limit ? Number(limit) : undefined,
      remaining: remaining ? Number(remaining) : undefined,
      resetAt,
      retryAfterMs,
    };
  }

  async request<T>(req: RequestOptions): Promise<T> {
    const url = new URL(this.opts.baseUrl.replace(/\/$/, "") + req.path);
    if (req.query) {
      for (const [k, v] of Object.entries(req.query)) {
        if (v === undefined || v === null) continue;
        url.searchParams.set(k, String(v));
      }
    }

    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.opts.apiKey}`,
      Accept: "application/json",
      ...(req.headers ?? {}),
    };
    // User-Agent is a forbidden header in browsers (the browser sets it).
    // Only set it in non-browser runtimes (Node, Deno, Bun, workers).
    if (!isBrowserLike()) headers["User-Agent"] = this.opts.userAgent;

    let body: BodyInit | undefined;
    if (req.json !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(req.json);
    } else if (req.body !== undefined) {
      body = req.body;
    }

    let attempt = 0;
    let lastErr: unknown;
    while (attempt <= this.opts.maxRetries) {
      const ac = new AbortController();
      const timeout = setTimeout(() => ac.abort(), this.opts.timeoutMs);
      const signal = req.signal
        ? mergeSignals(req.signal, ac.signal)
        : ac.signal;

      try {
        const res = await this.opts.fetch(url.toString(), {
          method: req.method ?? "GET",
          headers,
          body,
          signal,
        });
        clearTimeout(timeout);

        const rl = this.parseRateLimit(res);
        if (rl.limit !== undefined || rl.remaining !== undefined) {
          this.opts.onRateLimit?.(rl);
        }

        if (res.ok) {
          if (req.raw) return res as unknown as T;
          if (res.status === 204) return undefined as T;
          const ct = res.headers.get("content-type") ?? "";
          if (ct.includes("application/json")) return (await res.json()) as T;
          return (await res.text()) as unknown as T;
        }

        // retryable?
        if (
          (res.status === 429 || res.status >= 500) &&
          attempt < this.opts.maxRetries
        ) {
          const delay =
            rl.retryAfterMs ?? backoffMs(attempt);
          await sleep(delay);
          attempt++;
          continue;
        }

        // build typed error
        let parsed: any = undefined;
        const ct = res.headers.get("content-type") ?? "";
        if (ct.includes("application/json")) {
          parsed = await res.json().catch(() => undefined);
        } else {
          parsed = await res.text().catch(() => undefined);
        }
        const msg =
          (parsed && typeof parsed === "object" && parsed.error) ||
          (typeof parsed === "string" && parsed) ||
          `HTTP ${res.status}`;
        throw new AudioCessError({
          message: msg,
          code: codeFromStatus(res.status, parsed),
          status: res.status,
          requestId: res.headers.get("x-request-id") ?? undefined,
          body: parsed,
        });
      } catch (err: any) {
        clearTimeout(timeout);
        if (err instanceof AudioCessError) throw err;
        // network / abort
        const isAbort = err?.name === "AbortError";
        if (attempt < this.opts.maxRetries && !isUserAbort(err, req.signal)) {
          await sleep(backoffMs(attempt));
          attempt++;
          lastErr = err;
          continue;
        }
        throw new AudioCessError({
          message: isAbort ? "Request timed out" : err?.message ?? "Network error",
          code: isAbort ? "timeout" : "network_error",
        });
      }
    }
    throw new AudioCessError({
      message: (lastErr as any)?.message ?? "Request failed",
      code: "network_error",
    });
  }
}

function backoffMs(attempt: number): number {
  // Full jitter, capped at 30s.
  const base = Math.min(30_000, 500 * 2 ** attempt);
  return Math.floor(Math.random() * base);
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function isUserAbort(err: any, userSignal?: AbortSignal): boolean {
  return err?.name === "AbortError" && !!userSignal?.aborted;
}

function isBrowserLike(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof (window as any).document !== "undefined"
  );
}

function mergeSignals(a: AbortSignal, b: AbortSignal): AbortSignal {
  if ("any" in AbortSignal && typeof (AbortSignal as any).any === "function") {
    return (AbortSignal as any).any([a, b]);
  }
  const ctrl = new AbortController();
  const onAbort = () => ctrl.abort();
  a.addEventListener("abort", onAbort);
  b.addEventListener("abort", onAbort);
  return ctrl.signal;
}
