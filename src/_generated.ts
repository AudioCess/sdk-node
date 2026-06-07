// AUTO-GENERATED from openapi.v1.json by scripts/codegen.ts.
// DO NOT EDIT BY HAND. Run `pnpm codegen` to regenerate.
//
// One descriptor per OpenAPI operationId. The ergonomics client in
// `./client.ts` composes these via `OPERATIONS.<operationId>` so the spec
// stays the single source of truth.

export interface OperationDescriptor {
  readonly operationId: string;
  readonly method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  readonly pathTemplate: string;
  readonly pathParams: readonly string[];
  build(params: Record<string, string | number>): string;
}

function build(template: string, params: Record<string, string | number>): string {
  return template.replace(/\{([^}]+)\}/g, (_, name: string) => {
    const v = params[name];
    if (v === undefined || v === null) {
      throw new Error(`Missing path parameter: ${name}`);
    }
    return encodeURIComponent(String(v));
  });
}

export const OPERATIONS = {
  analyzeJob: {
    operationId: "analyzeJob",
    method: "POST",
    pathTemplate: "/jobs/{id}/analyze",
    pathParams: ["id"] as const,
    build(params) { return build("/jobs/{id}/analyze", params); },
  },
  convertJob: {
    operationId: "convertJob",
    method: "POST",
    pathTemplate: "/jobs/{id}/convert",
    pathParams: ["id"] as const,
    build(params) { return build("/jobs/{id}/convert", params); },
  },
  createJobVersion: {
    operationId: "createJobVersion",
    method: "POST",
    pathTemplate: "/jobs/{id}/versions",
    pathParams: ["id"] as const,
    build(params) { return build("/jobs/{id}/versions", params); },
  },
  downloadJob: {
    operationId: "downloadJob",
    method: "GET",
    pathTemplate: "/jobs/{id}/download",
    pathParams: ["id"] as const,
    build(params) { return build("/jobs/{id}/download", params); },
  },
  editJob: {
    operationId: "editJob",
    method: "POST",
    pathTemplate: "/jobs/{id}/edit",
    pathParams: ["id"] as const,
    build(params) { return build("/jobs/{id}/edit", params); },
  },
  getJob: {
    operationId: "getJob",
    method: "GET",
    pathTemplate: "/jobs/{id}",
    pathParams: ["id"] as const,
    build(params) { return build("/jobs/{id}", params); },
  },
  getJobMetadata: {
    operationId: "getJobMetadata",
    method: "GET",
    pathTemplate: "/jobs/{id}/metadata",
    pathParams: ["id"] as const,
    build(params) { return build("/jobs/{id}/metadata", params); },
  },
  getMe: {
    operationId: "getMe",
    method: "GET",
    pathTemplate: "/me",
    pathParams: [] as const,
    build(params) { return build("/me", params); },
  },
  getSubscription: {
    operationId: "getSubscription",
    method: "GET",
    pathTemplate: "/subscription",
    pathParams: [] as const,
    build(params) { return build("/subscription", params); },
  },
  getUsage: {
    operationId: "getUsage",
    method: "GET",
    pathTemplate: "/usage",
    pathParams: [] as const,
    build(params) { return build("/usage", params); },
  },
  listApiKeys: {
    operationId: "listApiKeys",
    method: "GET",
    pathTemplate: "/keys",
    pathParams: [] as const,
    build(params) { return build("/keys", params); },
  },
  listJobs: {
    operationId: "listJobs",
    method: "GET",
    pathTemplate: "/jobs",
    pathParams: [] as const,
    build(params) { return build("/jobs", params); },
  },
  listJobVersions: {
    operationId: "listJobVersions",
    method: "GET",
    pathTemplate: "/jobs/{id}/versions",
    pathParams: ["id"] as const,
    build(params) { return build("/jobs/{id}/versions", params); },
  },
  listPlans: {
    operationId: "listPlans",
    method: "GET",
    pathTemplate: "/plans",
    pathParams: [] as const,
    build(params) { return build("/plans", params); },
  },
  mixdownTracks: {
    operationId: "mixdownTracks",
    method: "POST",
    pathTemplate: "/audio/mixdown",
    pathParams: [] as const,
    build(params) { return build("/audio/mixdown", params); },
  },
  tagJob: {
    operationId: "tagJob",
    method: "POST",
    pathTemplate: "/jobs/{id}/tag",
    pathParams: ["id"] as const,
    build(params) { return build("/jobs/{id}/tag", params); },
  },
  transcribeJob: {
    operationId: "transcribeJob",
    method: "POST",
    pathTemplate: "/jobs/{id}/transcribe",
    pathParams: ["id"] as const,
    build(params) { return build("/jobs/{id}/transcribe", params); },
  },
  updateJobMetadata: {
    operationId: "updateJobMetadata",
    method: "POST",
    pathTemplate: "/jobs/{id}/metadata",
    pathParams: ["id"] as const,
    build(params) { return build("/jobs/{id}/metadata", params); },
  },
  uploadFile: {
    operationId: "uploadFile",
    method: "POST",
    pathTemplate: "/upload",
    pathParams: [] as const,
    build(params) { return build("/upload", params); },
  },
} as const satisfies Record<string, OperationDescriptor>;

export type OperationId = keyof typeof OPERATIONS;
export const OPERATION_IDS: readonly OperationId[] = Object.keys(OPERATIONS) as OperationId[];
