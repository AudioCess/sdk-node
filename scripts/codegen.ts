#!/usr/bin/env tsx
/**
 * Regenerates `src/_generated.ts` (the operations table) from
 * `openapi.v1.json`, and syncs the package version + client `VERSION` to the
 * spec's `info.version`.
 *
 * The OpenAPI document is the single source of truth:
 *   - `info.version` drives the npm package version and SDK `VERSION` constant.
 *   - Every `operationId` in `paths.*` is emitted into `src/_generated.ts` as
 *     a typed operation descriptor (method + path template + path params).
 *   - The hand-written ergonomics client (`src/client.ts`) wraps those
 *     descriptors via `OPERATIONS.<operationId>` — no path strings or HTTP
 *     verbs are hardcoded in the client.
 *   - Codegen fails if any spec operationId is missing a wrapper, or if any
 *     wrapper references an operationId that no longer exists in the spec.
 *
 * Refresh the snapshot from the live API with
 * `pnpm --filter @workspace/scripts snapshot-openapi` (see
 * `scripts/src/snapshot-openapi.ts`).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const spec = JSON.parse(readFileSync(resolve(root, "openapi.v1.json"), "utf8"));
const pkgPath = resolve(root, "package.json");
const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));

const version: string = spec.info?.version;
if (!version) {
  console.error("openapi.v1.json is missing info.version");
  process.exit(1);
}

let changed = false;
if (pkg.version !== version) {
  pkg.version = version;
  writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");
  changed = true;
  console.log(`✓ Bumped package.json version → ${version}`);
}

const clientPath = resolve(root, "src/client.ts");
const clientSrc = readFileSync(clientPath, "utf8");
const nextClient = clientSrc.replace(
  /export const VERSION = "[^"]+";/,
  `export const VERSION = "${version}";`,
);
if (nextClient !== clientSrc) {
  writeFileSync(clientPath, nextClient);
  changed = true;
  console.log(`✓ Bumped src/client.ts VERSION → ${version}`);
}

// --- Emit operations table directly from the spec ---------------------------
interface OpDesc {
  operationId: string;
  method: string;
  path: string;
  pathParams: string[];
  summary?: string;
}

const HTTP_METHODS = new Set(["get", "post", "put", "patch", "delete"]);
const ops: OpDesc[] = [];
for (const [pth, methods] of Object.entries(spec.paths as Record<string, any>)) {
  for (const [method, op] of Object.entries(methods as Record<string, any>)) {
    if (!HTTP_METHODS.has(method)) continue;
    if (!op || typeof op !== "object" || !op.operationId) continue;
    const params = ((op.parameters ?? []) as any[])
      .filter((p) => p?.in === "path")
      .map((p) => p.name as string);
    ops.push({
      operationId: op.operationId,
      method: method.toUpperCase(),
      path: pth,
      pathParams: params,
      summary: op.summary,
    });
  }
}
ops.sort((a, b) => a.operationId.localeCompare(b.operationId));

const header = `// AUTO-GENERATED from openapi.v1.json by scripts/codegen.ts.
// DO NOT EDIT BY HAND. Run \`pnpm codegen\` to regenerate.
//
// One descriptor per OpenAPI operationId. The ergonomics client in
// \`./client.ts\` composes these via \`OPERATIONS.<operationId>\` so the spec
// stays the single source of truth.

export interface OperationDescriptor {
  readonly operationId: string;
  readonly method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  readonly pathTemplate: string;
  readonly pathParams: readonly string[];
  build(params: Record<string, string | number>): string;
}

function build(template: string, params: Record<string, string | number>): string {
  return template.replace(/\\{([^}]+)\\}/g, (_, name: string) => {
    const v = params[name];
    if (v === undefined || v === null) {
      throw new Error(\`Missing path parameter: \${name}\`);
    }
    return encodeURIComponent(String(v));
  });
}

`;

const body = ops
  .map(
    (o) =>
      `  ${o.operationId}: {\n` +
      `    operationId: ${JSON.stringify(o.operationId)},\n` +
      `    method: ${JSON.stringify(o.method)},\n` +
      `    pathTemplate: ${JSON.stringify(o.path)},\n` +
      `    pathParams: ${JSON.stringify(o.pathParams)} as const,\n` +
      `    build(params) { return build(${JSON.stringify(o.path)}, params); },\n` +
      `  }`,
  )
  .join(",\n");

const generated =
  header +
  `export const OPERATIONS = {\n${body},\n} as const satisfies Record<string, OperationDescriptor>;\n\n` +
  `export type OperationId = keyof typeof OPERATIONS;\n` +
  `export const OPERATION_IDS: readonly OperationId[] = Object.keys(OPERATIONS) as OperationId[];\n`;

const genPath = resolve(root, "src/_generated.ts");
let existing = "";
try { existing = readFileSync(genPath, "utf8"); } catch {}
if (existing !== generated) {
  writeFileSync(genPath, generated);
  changed = true;
  console.log(`✓ Regenerated src/_generated.ts (${ops.length} operations)`);
}

// --- Coverage gate ----------------------------------------------------------
// Every operationId in the spec must be referenced by the hand-written
// client. The client refers to operations as `OPERATIONS.<operationId>`;
// we grep for those references.
const refRe = /OPERATIONS\.([A-Za-z0-9_]+)/g;
const referenced = new Set<string>();
for (const m of clientSrc.matchAll(refRe)) referenced.add(m[1]);
const missing = ops.filter((o) => !referenced.has(o.operationId));
const stale = [...referenced].filter(
  (id) => !ops.some((o) => o.operationId === id),
);
if (missing.length || stale.length) {
  if (missing.length) {
    console.error(
      `✗ Missing ergonomics wrappers for operationId(s): ${missing.map((o) => o.operationId).join(", ")}\n` +
        `  Add wrappers in src/client.ts referencing OPERATIONS.<id>.`,
    );
  }
  if (stale.length) {
    console.error(
      `✗ Client references operationId(s) not in spec: ${stale.join(", ")}\n` +
        `  Remove stale wrappers or update openapi.v1.json.`,
    );
  }
  process.exit(1);
}

if (!changed) console.log("✓ Already up to date.");
console.log(`✓ ${ops.length}/${ops.length} operations wired.`);
