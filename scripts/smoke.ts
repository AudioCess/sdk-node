#!/usr/bin/env tsx
/**
 * End-to-end smoke test for the published Node SDK. Runs against a live API.
 *
 *   AUDIOCESS_API_KEY=sk-ac-... AUDIOCESS_BASE_URL=https://test.audiocess.app/api/v1 \
 *     tsx scripts/smoke.ts [./sample.mp3]
 *
 * Point AUDIOCESS_BASE_URL at the Test environment so this can run unattended
 * in CI on every release without touching prod data. The release pipeline
 * (`scripts/src/release-sdks.ts`) invokes this script after the unit tests and
 * before npm publish — a failure here aborts the release.
 *
 * If no audio path is given, falls back to the bundled fixture
 * `test/fixtures/sample.mp3` (a 1-second 440 Hz sine wave generated with
 * ffmpeg/lame — public domain).
 *
 * Cleanup: every job this script creates is uploaded under a `smoke-<ts>-...`
 * filename and tracked in `createdJobIds`. A `finally` block deletes each one
 * (best-effort) so the Test environment doesn't accumulate orphan jobs and
 * uploaded files over many release runs. The scheduled sweep in
 * `scripts/src/cleanup-test-env.ts` is a safety net for anything this misses.
 */
import { readFileSync, statSync } from "node:fs";
import { basename, dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { AudioCess } from "../src/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const DEFAULT_FIXTURE = resolve(here, "..", "test", "fixtures", "sample.mp3");

export const SMOKE_FILENAME_PREFIX = "smoke-";

function smokeFilename(srcPath: string): string {
  const ext = extname(srcPath) || ".mp3";
  const base = basename(srcPath, ext).replace(/^smoke-/, "");
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  return `${SMOKE_FILENAME_PREFIX}${ts}-${base}${ext}`;
}

async function deleteJob(
  baseUrl: string,
  apiKey: string,
  jobId: string,
): Promise<void> {
  const url = `${baseUrl.replace(/\/$/, "")}/jobs/${encodeURIComponent(jobId)}`;
  const res = await fetch(url, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
    },
  });
  if (!res.ok && res.status !== 404) {
    throw new Error(`DELETE ${url} → ${res.status} ${res.statusText}`);
  }
}

async function main() {
  const apiKey = process.env.AUDIOCESS_API_KEY;
  if (!apiKey) throw new Error("Set AUDIOCESS_API_KEY (sk-ac-...)");
  const baseUrl = process.env.AUDIOCESS_BASE_URL;
  const file = process.argv[2] ?? DEFAULT_FIXTURE;

  const af = new AudioCess({ apiKey, baseUrl });
  const createdJobIds: string[] = [];

  try {
    console.log("→ me.get()");
    const me = await af.me.get();
    console.log(`  ${me.username} · ${me.plan} · ${me.filesUsedThisMonth}/${me.filesLimit}`);

    console.log("→ usage.get({ range: '7d' })");
    const usage = await af.usage.get({ range: "7d" });
    console.log(
      `  range=${usage.range} total=${usage.totalRequests} (ok=${usage.successRequests} fail=${usage.errorRequests})`,
    );

    const abs = resolve(file);
    const data = readFileSync(abs);
    const size = statSync(abs).size;
    const uploadName = smokeFilename(abs);
    console.log(`→ upload(${uploadName}, ${size} bytes)`);
    const up = await af.jobs.upload({ data, filename: uploadName });
    createdJobIds.push(up.job_id);
    console.log(`  job_id=${up.job_id}`);

    console.log(`→ convert(${up.job_id}, wav)`);
    const conv = await af.jobs.convert(up.job_id, { format: "wav", sample_rate: 48000 });
    createdJobIds.push(conv.job_id);
    console.log(`  new job_id=${conv.job_id}`);

    console.log(`→ waitFor(${conv.job_id})`);
    const done = await af.jobs.waitFor(conv.job_id, { timeoutMs: 120_000 });
    console.log(`  status=${done.status} download=${done.downloadUrl?.slice(0, 60)}…`);

    console.log("→ download()");
    const blob = await af.jobs.download(conv.job_id);
    console.log(`  ${blob.size} bytes ✓`);

    // Also exercise the streaming surface (`downloadStream` → web
    // `ReadableStream<Uint8Array>` consumed via `for await`). The Node SDK is
    // fully async/await by default, so the steps above already cover the
    // promise transport + polling loop — but the streamed-download path is a
    // separate code path in the client (raw `Response`, no `.blob()` buffering)
    // and a separate published surface (web-streams body + async iteration).
    // A regression there (e.g. losing `res.body`, breaking async iteration on
    // the returned stream, or buffering the whole response) would otherwise
    // slip through release.
    console.log("→ downloadStream()");
    const stream = await af.jobs.downloadStream(conv.job_id);
    let streamedBytes = 0;
    let chunkCount = 0;
    for await (const chunk of stream as unknown as AsyncIterable<Uint8Array>) {
      streamedBytes += chunk.byteLength;
      chunkCount++;
    }
    if (streamedBytes !== blob.size) {
      throw new Error(
        `downloadStream byte mismatch: stream=${streamedBytes} blob=${blob.size}`,
      );
    }
    if (chunkCount === 0) {
      throw new Error("downloadStream yielded zero chunks");
    }
    console.log(`  ${streamedBytes} bytes in ${chunkCount} chunk(s) ✓`);

    console.log("\nSmoke test passed.");
  } finally {
    if (createdJobIds.length && baseUrl) {
      console.log(`\n→ cleanup: deleting ${createdJobIds.length} smoke job(s)`);
      for (const id of createdJobIds) {
        try {
          await deleteJob(baseUrl, apiKey, id);
          console.log(`  deleted ${id}`);
        } catch (e: any) {
          console.warn(`  WARN: failed to delete ${id}: ${e?.message ?? e}`);
        }
      }
    } else if (createdJobIds.length && !baseUrl) {
      console.warn(
        `\n  WARN: AUDIOCESS_BASE_URL not set; cannot clean up ${createdJobIds.length} smoke job(s)`,
      );
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
