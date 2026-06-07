# `@audiocess/sdk`

Official AudioCess SDK for Node.js and the browser. Fully typed, generated from the OpenAPI spec, with built-in retries, polling helpers, and typed errors.

## Install

```bash
npm install @audiocess/sdk
# or
pnpm add @audiocess/sdk
```

Requires Node 18+ (uses native `fetch` and `FormData`).

## 30-second quickstart

```ts
import { readFileSync } from "node:fs";
import { AudioCess } from "@audiocess/sdk";

const af = new AudioCess({ apiKey: process.env.AUDIOCESS_API_KEY! });

const up = await af.jobs.upload({
  data: readFileSync("./podcast.mp3"),
  filename: "podcast.mp3",
});

const conv = await af.jobs.convert(up.job_id, { format: "wav", sample_rate: 48000 });
const done = await af.jobs.waitFor(conv.job_id);

const blob = await af.jobs.download(done.id);
```

## Features

- Idiomatic, fully typed resource client: `af.me`, `af.plans`, `af.jobs`, `af.jobs.metadata`.
- Auto retries with full-jitter exponential backoff on `429` and `5xx` (configurable via `maxRetries`).
- `Retry-After` and `X-RateLimit-*` headers respected and surfaced via `onRateLimit`.
- `jobs.waitFor(id, { timeoutMs })` polls with growing intervals until the job completes or fails.
- Typed `AudioCessError` with semantic `code`s (`unauthorized`, `quota_exceeded`, `rate_limited`, `not_found`, `timeout`, ...).
- Pluggable `fetch` so you can use it in Node, the browser, edge runtimes, or with a mock in tests.

## Configuration

```ts
new AudioCess({
  apiKey: "sk-ac-...",
  baseUrl: "https://audiocess.app/api/v1", // override for Test env
  timeoutMs: 60_000,
  maxRetries: 3,
  onRateLimit: (info) => console.log(info.remaining, "left"),
});
```

## Usage analytics

Pull aggregated request, latency, and processing stats for your account with `af.usage.get()`. Pass an optional `range` (`"24h"`, `"7d"`, `"30d"`, ...) and an optional `keyId` to scope the breakdown to a single API key.

```ts
const usage = await af.usage.get({ range: "7d" });

console.log(usage.totalRequests, "requests since", usage.since);
console.log("error rate:", usage.errorRate);
console.log("p95 latency:", usage.p95LatencyMs, "ms");
console.log("audio minutes processed:", usage.audioMinutesProcessed);

// Per-key breakdown
const keyUsage = await af.usage.get({ range: "30d", keyId: "key_123" });
```

The returned `UsageAggregate` includes `range`, `since`, `totalRequests`, `successRequests`, `errorRequests`, `errorRate`, `p50LatencyMs`, `p95LatencyMs`, `filesProcessed`, `audioMinutesProcessed`, `aiCalls`, plus optional `series`, `topEndpoints`, and `planLimits` snapshots.

## Docs

Full reference and snippets live at https://audiocess.app/docs.
