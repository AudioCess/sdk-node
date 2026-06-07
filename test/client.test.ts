import { describe, it, expect, vi } from "vitest";
import { AudioCess, AudioCessError } from "../src/index.js";

function fakeJson(body: any, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

function makeFetch(
  handler: (url: string, init: RequestInit) => Promise<Response> | Response,
) {
  return vi.fn(async (url: any, init: any) => handler(String(url), init));
}

describe("AudioCess client", () => {
  it("requires apiKey", () => {
    expect(() => new AudioCess({ apiKey: "" } as any)).toThrow(AudioCessError);
  });

  it("sends Authorization and parses JSON", async () => {
    const fetch = makeFetch((url, init) => {
      expect(url).toBe("https://test/api/v1/me");
      expect((init.headers as any).Authorization).toBe("Bearer sk-test");
      return fakeJson({
        id: "u1",
        username: "alice",
        plan: "pro",
        filesUsedThisMonth: 5,
        filesLimit: 100,
        filesRemaining: 95,
        quotaExceeded: false,
        quotaResetsOn: "2026-01-01",
      });
    });
    const af = new AudioCess({ apiKey: "sk-test", baseUrl: "https://test/api/v1", fetch });
    const me = await af.me.get();
    expect(me.username).toBe("alice");
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("retries on 5xx with exponential backoff", async () => {
    let n = 0;
    const fetch = makeFetch(() => {
      n++;
      if (n < 3) return new Response("boom", { status: 500 });
      return fakeJson({ jobs: [] });
    });
    const af = new AudioCess({
      apiKey: "k",
      baseUrl: "https://test/api/v1",
      fetch,
      maxRetries: 3,
    });
    const out = await af.jobs.list();
    expect(out.jobs).toEqual([]);
    expect(n).toBe(3);
  });

  it("honours Retry-After header on 429", async () => {
    let n = 0;
    const fetch = makeFetch(() => {
      n++;
      if (n === 1)
        return new Response("{}", {
          status: 429,
          headers: { "content-type": "application/json", "retry-after": "0" },
        });
      return fakeJson({ jobs: [] });
    });
    const af = new AudioCess({
      apiKey: "k",
      baseUrl: "https://test/api/v1",
      fetch,
      maxRetries: 2,
    });
    await af.jobs.list();
    expect(n).toBe(2);
  });

  it("surfaces rate-limit info via callback", async () => {
    const seen: any[] = [];
    const fetch = makeFetch(() =>
      fakeJson(
        { plans: [] },
        {
          headers: {
            "content-type": "application/json",
            "x-ratelimit-limit": "100",
            "x-ratelimit-remaining": "42",
          },
        },
      ),
    );
    const af = new AudioCess({
      apiKey: "k",
      baseUrl: "https://test/api/v1",
      fetch,
      onRateLimit: (i) => seen.push(i),
    });
    await af.plans.list();
    expect(seen[0]).toMatchObject({ limit: 100, remaining: 42 });
  });

  it("throws typed AudioCessError on 401", async () => {
    const fetch = makeFetch(() =>
      new Response(JSON.stringify({ error: "Invalid key" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      }),
    );
    const af = new AudioCess({
      apiKey: "k",
      baseUrl: "https://test/api/v1",
      fetch,
      maxRetries: 0,
    });
    await expect(af.me.get()).rejects.toMatchObject({
      name: "AudioCessError",
      code: "unauthorized",
      status: 401,
    });
  });

  it("maps 403 quota errors to quota_exceeded", async () => {
    const fetch = makeFetch(() =>
      new Response(JSON.stringify({ error: "Monthly quota exceeded" }), {
        status: 403,
        headers: { "content-type": "application/json" },
      }),
    );
    const af = new AudioCess({
      apiKey: "k",
      baseUrl: "https://test/api/v1",
      fetch,
      maxRetries: 0,
    });
    await expect(af.jobs.list()).rejects.toMatchObject({
      code: "quota_exceeded",
    });
  });

  it("uploads as multipart/form-data", async () => {
    let captured: any;
    const fetch = makeFetch((_, init) => {
      captured = init;
      return fakeJson({ job_id: "j1", format: "mp3" });
    });
    const af = new AudioCess({ apiKey: "k", baseUrl: "https://test/api/v1", fetch });
    const out = await af.jobs.upload({
      data: new Uint8Array([1, 2, 3]),
      filename: "x.mp3",
    });
    expect(out.job_id).toBe("j1");
    expect(captured.body).toBeInstanceOf(FormData);
    expect((captured.body as FormData).get("file")).toBeInstanceOf(Blob);
  });

  it("waitFor polls until completed", async () => {
    const statuses = ["processing", "processing", "completed"];
    const fetch = makeFetch(() =>
      fakeJson({ id: "j", status: statuses.shift(), downloadUrl: "https://x" }),
    );
    const af = new AudioCess({ apiKey: "k", baseUrl: "https://test/api/v1", fetch });
    const job = await af.jobs.waitFor("j", { intervalMs: 1, maxIntervalMs: 1 });
    expect(job.status).toBe("completed");
  });

  it("wires all new endpoints to the spec via OPERATIONS", async () => {
    const calls: Array<{ url: string; method: string }> = [];
    const fetch = makeFetch((url, init) => {
      calls.push({ url, method: String(init.method || "GET") });
      return fakeJson({});
    });
    const af = new AudioCess({ apiKey: "k", baseUrl: "https://t/api/v1", fetch });
    await af.subscription.get();
    await af.keys.list();
    await af.jobs.mixdown({ tracks: [{ jobId: "a" }, { jobId: "b" }] });
    await af.jobs.transcribe("J/1");
    await af.jobs.analyze("J/1");
    await af.jobs.tag("J/1");
    await af.jobs.versions.list("J/1");
    await af.jobs.versions.create("J/1", { label: "v2" });
    expect(calls).toEqual([
      { url: "https://t/api/v1/subscription", method: "GET" },
      { url: "https://t/api/v1/keys", method: "GET" },
      { url: "https://t/api/v1/audio/mixdown", method: "POST" },
      { url: "https://t/api/v1/jobs/J%2F1/transcribe", method: "POST" },
      { url: "https://t/api/v1/jobs/J%2F1/analyze", method: "POST" },
      { url: "https://t/api/v1/jobs/J%2F1/tag", method: "POST" },
      { url: "https://t/api/v1/jobs/J%2F1/versions", method: "GET" },
      { url: "https://t/api/v1/jobs/J%2F1/versions", method: "POST" },
    ]);
  });

  it("omits User-Agent header in browser-like environments", async () => {
    const originalWindow = (globalThis as any).window;
    (globalThis as any).window = { document: {} };
    try {
      let captured: any;
      const fetch = makeFetch((_, init) => {
        captured = init;
        return fakeJson({ plans: [] });
      });
      const af = new AudioCess({ apiKey: "k", baseUrl: "https://t/api/v1", fetch });
      await af.plans.list();
      expect((captured.headers as Record<string, string>)["User-Agent"]).toBeUndefined();
      expect((captured.headers as Record<string, string>).Authorization).toBe("Bearer k");
    } finally {
      if (originalWindow === undefined) delete (globalThis as any).window;
      else (globalThis as any).window = originalWindow;
    }
  });

  it("usage.get() issues GET /usage with range and keyId query params", async () => {
    const calls: Array<{ url: string; method: string }> = [];
    const fetch = makeFetch((url, init) => {
      calls.push({ url, method: String(init.method || "GET") });
      return fakeJson({
        range: "7d",
        windowStart: "2026-01-01T00:00:00Z",
        windowEnd: "2026-01-08T00:00:00Z",
        totalRequests: 42,
        successfulRequests: 40,
        failedRequests: 2,
        byEndpoint: [],
        byKey: [],
      });
    });
    const af = new AudioCess({ apiKey: "k", baseUrl: "https://t/api/v1", fetch });
    const out = await af.usage.get({ range: "7d", keyId: "abc" });
    expect(calls).toEqual([
      { url: "https://t/api/v1/usage?range=7d&keyId=abc", method: "GET" },
    ]);
    expect(out.range).toBe("7d");
    expect(out.totalRequests).toBe(42);
  });

  it("usage.get() with no options omits query params", async () => {
    const calls: Array<{ url: string; method: string }> = [];
    const fetch = makeFetch((url, init) => {
      calls.push({ url, method: String(init.method || "GET") });
      return fakeJson({
        range: "30d",
        windowStart: "2026-01-01T00:00:00Z",
        windowEnd: "2026-01-31T00:00:00Z",
        totalRequests: 0,
        successfulRequests: 0,
        failedRequests: 0,
        byEndpoint: [],
        byKey: [],
      });
    });
    const af = new AudioCess({ apiKey: "k", baseUrl: "https://t/api/v1", fetch });
    await af.usage.get();
    expect(calls).toEqual([
      { url: "https://t/api/v1/usage", method: "GET" },
    ]);
  });

  it("waitFor throws on failed status", async () => {
    const fetch = makeFetch(() =>
      fakeJson({ id: "j", status: "failed", errorMessage: "decode error" }),
    );
    const af = new AudioCess({ apiKey: "k", baseUrl: "https://test/api/v1", fetch });
    await expect(
      af.jobs.waitFor("j", { intervalMs: 1, maxIntervalMs: 1, timeoutMs: 1000 }),
    ).rejects.toMatchObject({ message: "decode error" });
  });
});
