import { createHmac, timingSafeEqual } from "node:crypto";
import { Transport, type RateLimitInfo } from "./transport.js";
import { AudioCessError } from "./errors.js";
import { OPERATIONS } from "./_generated.js";
import type {
  AnalyzeResponse,
  ApiKeyList,
  ConvertRequest,
  ConvertResponse,
  EditRequest,
  Job,
  JobList,
  JobVersion,
  JobVersionList,
  Me,
  Metadata,
  MetadataUpdate,
  MixdownRequest,
  MixdownResponse,
  PlanList,
  Subscription,
  TagRequest,
  TagResponse,
  TranscribeResponse,
  UploadResponse,
  UsageAggregate,
  UsageQuery,
} from "./types.js";

export interface AudioCessOptions {
  apiKey: string;
  baseUrl?: string;
  fetch?: typeof fetch;
  /** Per-request timeout in ms. Default 60_000. */
  timeoutMs?: number;
  /** Max retries on 429/5xx/network errors. Default 3. */
  maxRetries?: number;
  /** Callback fired on every response that carries rate-limit headers. */
  onRateLimit?: (info: RateLimitInfo) => void;
}

export interface UploadFileLike {
  data: Blob | ArrayBuffer | Uint8Array;
  filename: string;
  contentType?: string;
}

export interface WaitForOptions {
  /** Total time to wait in ms. Default 5 minutes. */
  timeoutMs?: number;
  /** Min poll interval in ms. Default 1500. */
  intervalMs?: number;
  /** Max poll interval in ms (interval grows up to this). Default 10000. */
  maxIntervalMs?: number;
  /** Abort the wait. */
  signal?: AbortSignal;
}

const DEFAULT_BASE_URL = "https://audiocess.app/api/v1";

/**
 * Verify an AudioCess webhook signature.
 *
 * @param body  Raw request body as received (string or Buffer/Uint8Array).
 * @param header Value of the `Audiocess-Signature` header.
 * @param secret The endpoint's signing secret (`whsec_…`).
 * @param opts  Optional `{ toleranceSeconds }` (default 300).
 */
export function verifyWebhook(
  body: string | Uint8Array,
  header: string | undefined | null,
  secret: string,
  opts: { toleranceSeconds?: number } = {},
): boolean {
  if (!header || typeof header !== "string" || !secret) return false;
  const tolerance = opts.toleranceSeconds ?? 300;
  const bodyStr = typeof body === "string" ? body : new TextDecoder().decode(body);
  let ts: number | null = null;
  const sigs: string[] = [];
  for (const part of header.split(",")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq);
    const v = trimmed.slice(eq + 1);
    if (k === "t") ts = parseInt(v, 10);
    else if (k === "v1") sigs.push(v);
  }
  if (ts === null || !Number.isFinite(ts) || sigs.length === 0) return false;
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - ts) > tolerance) return false;

  const expected = createHmac("sha256", secret).update(`${ts}.${bodyStr}`).digest("hex");
  const expectedBuf = Buffer.from(expected, "hex");
  for (const sig of sigs) {
    let sigBuf: Buffer;
    try { sigBuf = Buffer.from(sig, "hex"); } catch { continue; }
    if (sigBuf.length !== expectedBuf.length) continue;
    if (timingSafeEqual(sigBuf, expectedBuf)) return true;
  }
  return false;
}

export class AudioCess {
  private readonly transport: Transport;

  /** Verify an AudioCess webhook signature. See {@link verifyWebhook}. */
  static verifyWebhook = verifyWebhook;
  readonly jobs: JobsResource;
  readonly me: MeResource;
  readonly plans: PlansResource;
  readonly keys: KeysResource;
  readonly subscription: SubscriptionResource;
  readonly usage: UsageResource;

  constructor(opts: AudioCessOptions) {
    if (!opts.apiKey) {
      throw new AudioCessError({
        message: "apiKey is required",
        code: "validation_error",
      });
    }
    const fetchImpl = opts.fetch ?? globalThis.fetch;
    if (!fetchImpl) {
      throw new AudioCessError({
        message: "No global fetch available; pass `fetch` in options",
        code: "validation_error",
      });
    }
    this.transport = new Transport({
      apiKey: opts.apiKey,
      baseUrl: opts.baseUrl ?? DEFAULT_BASE_URL,
      fetch: fetchImpl,
      timeoutMs: opts.timeoutMs ?? 60_000,
      maxRetries: opts.maxRetries ?? 3,
      userAgent: `audiocess-node/${VERSION}`,
      onRateLimit: opts.onRateLimit,
    });
    this.jobs = new JobsResource(this.transport);
    this.me = new MeResource(this.transport);
    this.plans = new PlansResource(this.transport);
    this.keys = new KeysResource(this.transport);
    this.subscription = new SubscriptionResource(this.transport);
    this.usage = new UsageResource(this.transport);
  }
}

class MeResource {
  constructor(private readonly t: Transport) {}
  get(): Promise<Me> {
    return this.t.request<Me>({
      method: OPERATIONS.getMe.method,
      path: OPERATIONS.getMe.build({}),
    });
  }
}

class PlansResource {
  constructor(private readonly t: Transport) {}
  list(): Promise<PlanList> {
    return this.t.request<PlanList>({
      method: OPERATIONS.listPlans.method,
      path: OPERATIONS.listPlans.build({}),
    });
  }
}

class KeysResource {
  constructor(private readonly t: Transport) {}
  list(): Promise<ApiKeyList> {
    return this.t.request<ApiKeyList>({
      method: OPERATIONS.listApiKeys.method,
      path: OPERATIONS.listApiKeys.build({}),
    });
  }
}

class UsageResource {
  constructor(private readonly t: Transport) {}
  get(query: UsageQuery = {}): Promise<UsageAggregate> {
    return this.t.request<UsageAggregate>({
      method: OPERATIONS.getUsage.method,
      path: OPERATIONS.getUsage.build({}),
      query: { range: query.range, keyId: query.keyId },
    });
  }
}

class SubscriptionResource {
  constructor(private readonly t: Transport) {}
  get(): Promise<Subscription> {
    return this.t.request<Subscription>({
      method: OPERATIONS.getSubscription.method,
      path: OPERATIONS.getSubscription.build({}),
    });
  }
}

class JobsResource {
  readonly metadata: MetadataResource;
  readonly versions: VersionsResource;
  constructor(private readonly t: Transport) {
    this.metadata = new MetadataResource(t);
    this.versions = new VersionsResource(t);
  }

  list(): Promise<JobList> {
    return this.t.request<JobList>({
      method: OPERATIONS.listJobs.method,
      path: OPERATIONS.listJobs.build({}),
    });
  }

  get(id: string): Promise<Job> {
    return this.t.request<Job>({
      method: OPERATIONS.getJob.method,
      path: OPERATIONS.getJob.build({ id }),
    });
  }

  async upload(file: UploadFileLike): Promise<UploadResponse> {
    const form = new FormData();
    const blob =
      file.data instanceof Blob
        ? file.data
        : new Blob([file.data as ArrayBuffer], {
            type: file.contentType ?? "application/octet-stream",
          });
    form.append("file", blob, file.filename);
    return this.t.request<UploadResponse>({
      method: OPERATIONS.uploadFile.method,
      path: OPERATIONS.uploadFile.build({}),
      body: form,
    });
  }

  convert(id: string, req: ConvertRequest): Promise<ConvertResponse> {
    return this.t.request<ConvertResponse>({
      method: OPERATIONS.convertJob.method,
      path: OPERATIONS.convertJob.build({ id }),
      json: req,
    });
  }

  edit(id: string, req: EditRequest): Promise<ConvertResponse> {
    return this.t.request<ConvertResponse>({
      method: OPERATIONS.editJob.method,
      path: OPERATIONS.editJob.build({ id }),
      json: req,
    });
  }

  mixdown(req: MixdownRequest): Promise<MixdownResponse> {
    return this.t.request<MixdownResponse>({
      method: OPERATIONS.mixdownTracks.method,
      path: OPERATIONS.mixdownTracks.build({}),
      json: req,
    });
  }

  transcribe(id: string): Promise<TranscribeResponse> {
    return this.t.request<TranscribeResponse>({
      method: OPERATIONS.transcribeJob.method,
      path: OPERATIONS.transcribeJob.build({ id }),
    });
  }

  analyze(id: string): Promise<AnalyzeResponse> {
    return this.t.request<AnalyzeResponse>({
      method: OPERATIONS.analyzeJob.method,
      path: OPERATIONS.analyzeJob.build({ id }),
    });
  }

  tag(id: string, req?: TagRequest): Promise<TagResponse> {
    return this.t.request<TagResponse>({
      method: OPERATIONS.tagJob.method,
      path: OPERATIONS.tagJob.build({ id }),
      json: req,
    });
  }

  async download(id: string): Promise<Blob> {
    const res = await this.t.request<Response>({
      method: OPERATIONS.downloadJob.method,
      path: OPERATIONS.downloadJob.build({ id }),
      raw: true,
    });
    return res.blob();
  }

  async downloadStream(id: string): Promise<ReadableStream<Uint8Array>> {
    const res = await this.t.request<Response>({
      method: OPERATIONS.downloadJob.method,
      path: OPERATIONS.downloadJob.build({ id }),
      raw: true,
    });
    if (!res.body) {
      throw new AudioCessError({
        message: "Empty response body",
        code: "server_error",
        status: res.status,
      });
    }
    return res.body;
  }

  async waitFor(id: string, opts: WaitForOptions = {}): Promise<Job> {
    const timeoutMs = opts.timeoutMs ?? 5 * 60_000;
    const minInterval = opts.intervalMs ?? 1_500;
    const maxInterval = opts.maxIntervalMs ?? 10_000;
    const start = Date.now();
    let interval = minInterval;
    while (true) {
      const job = await this.get(id);
      if (job.status === "completed") return job;
      if (job.status === "failed") {
        throw new AudioCessError({
          message: job.errorMessage ?? "Job failed",
          code: "server_error",
          body: job,
        });
      }
      if (Date.now() - start > timeoutMs) {
        throw new AudioCessError({
          message: `Timed out after ${Math.round(timeoutMs / 1000)}s waiting for job ${id}`,
          code: "timeout",
        });
      }
      await waitWithSignal(interval, opts.signal);
      interval = Math.min(maxInterval, Math.floor(interval * 1.5));
    }
  }
}

class MetadataResource {
  constructor(private readonly t: Transport) {}
  get(jobId: string): Promise<Metadata> {
    return this.t.request<Metadata>({
      method: OPERATIONS.getJobMetadata.method,
      path: OPERATIONS.getJobMetadata.build({ id: jobId }),
    });
  }
  set(jobId: string, tags: MetadataUpdate): Promise<ConvertResponse> {
    return this.t.request<ConvertResponse>({
      method: OPERATIONS.updateJobMetadata.method,
      path: OPERATIONS.updateJobMetadata.build({ id: jobId }),
      json: tags,
    });
  }
}

class VersionsResource {
  constructor(private readonly t: Transport) {}
  list(jobId: string): Promise<JobVersionList> {
    return this.t.request<JobVersionList>({
      method: OPERATIONS.listJobVersions.method,
      path: OPERATIONS.listJobVersions.build({ id: jobId }),
    });
  }
  create(jobId: string, opts: { label?: string } = {}): Promise<JobVersion> {
    return this.t.request<JobVersion>({
      method: OPERATIONS.createJobVersion.method,
      path: OPERATIONS.createJobVersion.build({ id: jobId }),
      json: opts,
    });
  }
}

function waitWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error("Aborted"));
    const t = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(new Error("Aborted"));
    };
    signal?.addEventListener("abort", onAbort);
  });
}

// Synced with package.json by `scripts/codegen.ts` (reads openapi info.version).
export const VERSION = "1.1.0";
