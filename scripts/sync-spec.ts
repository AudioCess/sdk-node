#!/usr/bin/env tsx
/**
 * Pull the canonical AudioCess OpenAPI document into this repo's
 * `openapi.v1.json` snapshot.
 *
 * The AudioCess main app repo is the single source of truth for the spec. This
 * SDK keeps a checked-in copy so codegen is reproducible offline and in CI,
 * and `sync-spec` is how that copy is refreshed from upstream.
 *
 * Source URL is taken from (in order):
 *   1. `--url=<...>` arg
 *   2. `AUDIOCESS_OPENAPI_URL` env var
 *   3. `https://audiocess.app/api/v1/openapi.json` (production default)
 *
 * Usage:
 *   pnpm sync-spec                 # fetch + write openapi.v1.json
 *   pnpm sync-spec --check         # CI: fail if the snapshot is stale
 *   pnpm codegen                   # sync-spec, then regenerate the client
 *
 * After a successful sync, run `pnpm codegen:spec-only` (or just `pnpm codegen`)
 * to regenerate the operations table and bump the version from info.version.
 */
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const dest = resolve(root, "openapi.v1.json");

const args = process.argv.slice(2);
const hasFlag = (name: string) => args.includes(name);
const getArg = (name: string) => {
  const pref = `${name}=`;
  for (const a of args) if (a.startsWith(pref)) return a.slice(pref.length);
  return undefined;
};

const DEFAULT_URL = "https://audiocess.app/api/v1/openapi.json";

function getUrl(): string {
  return (
    getArg("--url") ?? process.env.AUDIOCESS_OPENAPI_URL ?? DEFAULT_URL
  );
}

// Pin servers[].url to the public canonical base so the committed snapshot is
// byte-identical regardless of which environment it was fetched from. This
// mirrors the normalization the main app applies when it serves the spec.
function normalize(spec: {
  servers?: Array<{ url?: string; description?: string }>;
}): void {
  const canonicalBase = (
    process.env.AUDIOCESS_CANONICAL_BASE_URL ?? "https://audiocess.app"
  ).replace(/\/+$/, "");
  if (Array.isArray(spec.servers)) {
    spec.servers = spec.servers.map((s) =>
      s && typeof s.url === "string"
        ? { ...s, url: s.url.replace(/^https?:\/\/[^/]+/, canonicalBase) }
        : s,
    );
  }
}

async function main() {
  const url = getUrl();
  console.log(`▶ Fetching OpenAPI spec from ${url}`);
  let res: Response;
  try {
    res = await fetch(url);
  } catch (e: any) {
    console.error(`✗ Failed to reach ${url}: ${e?.message ?? e}`);
    process.exit(1);
  }
  if (!res.ok) {
    console.error(`✗ HTTP ${res.status} from ${url}`);
    process.exit(1);
  }
  const live = (await res.json()) as {
    info?: { version?: string };
    paths?: unknown;
    servers?: Array<{ url?: string; description?: string }>;
  };
  if (!live?.info?.version || !live?.paths) {
    console.error("✗ Response did not look like an OpenAPI document");
    process.exit(1);
  }
  normalize(live);
  const formatted = JSON.stringify(live, null, 2) + "\n";

  const previous = existsSync(dest) ? readFileSync(dest, "utf8") : "";
  if (previous === formatted) {
    console.log("✓ Snapshot already up to date (openapi.v1.json)");
    return;
  }

  if (hasFlag("--check") || process.env.CI_CHECK === "1") {
    console.error(
      "✗ OpenAPI snapshot drift detected.\n" +
        `  openapi.v1.json differs from ${url}.\n` +
        "  Run `pnpm sync-spec` locally, then `pnpm codegen`, and commit the result.",
    );
    process.exit(2);
  }

  writeFileSync(dest, formatted);
  console.log(
    `✓ Wrote openapi.v1.json (info.version=${live.info!.version})`,
  );
  console.log("  Now run `pnpm codegen` to regenerate the client.");
}

main().catch((e) => {
  console.error(e?.stack ?? e);
  process.exit(1);
});
