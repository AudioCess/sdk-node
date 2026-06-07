// Types mirroring the schemas in openapi.v1.json.
// Verified in lock-step with the spec by `scripts/codegen.ts`.

export type JobStatus = "pending" | "processing" | "completed" | "failed";

export type Plan = "free" | "pro" | "studio";

export type AudioFormat = "mp3" | "wav" | "flac" | "ogg" | "aac" | "m4a" | "opus";

export type EditOperation =
  | "trim"
  | "fadeIn"
  | "fadeOut"
  | "normalize"
  | "volume"
  | "reverse"
  | "noiseRemoval"
  | "broadcastCompress"
  | "applyEQ"
  | "applyCompressor";

export interface Me {
  id: string;
  username: string;
  plan: Plan;
  filesUsedThisMonth: number;
  filesLimit: number | "unlimited";
  filesRemaining: number | "unlimited";
  quotaExceeded: boolean;
  quotaResetsOn: string;
}

export interface Subscription {
  plan: Plan;
  status: string;
  currentPeriodEnd?: string | null;
  hasStripeAccount?: boolean;
}

export interface ApiKey {
  id: string;
  name: string;
  keyPrefix: string;
  lastUsedAt?: string | null;
  createdAt?: string;
}

export interface ApiKeyList {
  keys: ApiKey[];
}

export interface Job {
  id: string;
  status: JobStatus;
  operation?: string;
  originalFilename?: string;
  outputFilename?: string;
  format?: string;
  outputFormat?: string;
  duration?: number;
  size?: number;
  sampleRate?: number;
  channels?: number;
  bitrate?: number;
  errorMessage?: string | null;
  downloadUrl?: string | null;
  createdAt?: string;
}

export interface JobList {
  jobs: Job[];
}

export interface UploadResponse {
  job_id: string;
  filename?: string;
  format?: string;
  duration?: number;
  sampleRate?: number;
  channels?: number;
  bitrate?: number;
  size?: number;
}

export interface ConvertRequest {
  format?: AudioFormat;
  sample_rate?: number;
  bitrate?: number;
  channels?: 1 | 2;
}

export interface ConvertResponse {
  job_id: string;
  status?: string;
  output_format?: string;
  output_sample_rate?: number;
  download_url?: string;
}

export interface TrimEdit {
  operation: "trim";
  start: number;
  end: number;
}
export interface FadeEdit {
  operation: "fadeIn" | "fadeOut";
  duration: number;
}
export interface VolumeEdit {
  operation: "volume";
  gain_db: number;
}
export interface SimpleEdit {
  operation:
    | "normalize"
    | "reverse"
    | "noiseRemoval"
    | "broadcastCompress"
    | "applyEQ"
    | "applyCompressor";
}
export type EditRequest = TrimEdit | FadeEdit | VolumeEdit | SimpleEdit;

export interface MixTrack {
  jobId: string;
  startOffsetSeconds?: number;
  volume?: number;
  pan?: number;
  muted?: boolean;
}

export interface MixdownRequest {
  tracks: MixTrack[];
}

export interface MixdownResponse {
  job_id: string;
  status: string;
  track_count?: number;
  duration?: number;
  size?: number;
  format?: string;
  download_url?: string;
}

export interface JobVersion {
  id: string;
  jobId: string;
  versionNumber: number;
  label?: string;
  format?: string;
  sampleRate?: number;
  bitrate?: number;
  duration?: number;
  size?: number;
  channels?: number;
  createdAt?: string;
  downloadUrl?: string;
}

export interface JobVersionList {
  versions: JobVersion[];
}

export interface TranscribeSegment {
  start?: number;
  end?: number;
  text?: string;
}

export interface TranscribeResponse {
  transcript?: string;
  language?: string | null;
  segments?: TranscribeSegment[];
}

export interface AnalyzeInfo {
  format?: string;
  duration?: number;
  sampleRate?: number;
  channels?: number;
  bitrate?: number;
  size?: number;
}

export interface AnalyzeResponse {
  analysis?: string;
  score?: number;
  info?: AnalyzeInfo;
}

export interface MetadataTags {
  title?: string;
  artist?: string;
  album?: string;
  albumArtist?: string;
  composer?: string;
  year?: string;
  genre?: string;
  track?: string;
  comment?: string;
}

export interface TagRequest {
  transcript?: string;
}

export interface TagResponse {
  suggested?: string[];
  existingTags?: MetadataTags;
}

export interface Metadata {
  filename?: string;
  format?: string;
  duration?: number;
  sampleRate?: number;
  channels?: number;
  bitrate?: number;
  tags?: Record<string, string>;
}

export interface MetadataUpdate {
  title?: string;
  artist?: string;
  album?: string;
  year?: string;
  genre?: string;
  track?: string;
  comment?: string;
  album_artist?: string;
  composer?: string;
}

export interface PlanInfo {
  id: string;
  name: string;
  price: number;
  priceLabel?: string;
  filesPerMonth?: number;
  maxFileSizeMB?: number;
  features?: string[];
  popular?: boolean;
}

export interface PlanList {
  plans: PlanInfo[];
}

export interface ApiError {
  error: string;
  code?: string;
}

export type UsageRange = "24h" | "7d" | "30d";

export interface UsageSeriesPoint {
  bucketStart: string;
  success: number;
  error: number;
}

export interface UsageTopEndpoint {
  route: string;
  method: string;
  count: number;
}

export interface UsagePlanCounter {
  used: number;
  limit: number;
}

export interface UsagePlanLimits {
  plan: Plan;
  filesPerMonth: number | "unlimited";
  filesUsedThisMonth: number;
  aiTranscription?: UsagePlanCounter;
  aiAnalysis?: UsagePlanCounter;
  aiTagging?: UsagePlanCounter;
  aiMessage?: UsagePlanCounter;
}

export interface UsageAggregate {
  range: UsageRange | string;
  since: string;
  totalRequests: number;
  successRequests: number;
  errorRequests: number;
  errorRate: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
  filesProcessed: number;
  audioMinutesProcessed: number;
  aiCalls: number;
  series: UsageSeriesPoint[];
  topEndpoints: UsageTopEndpoint[];
  planLimits: UsagePlanLimits;
}

export interface UsageQuery {
  range?: UsageRange;
  keyId?: string;
}
