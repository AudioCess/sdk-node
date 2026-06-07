// Quickstart: upload → convert → wait → download against the real AudioCess
// API using the published Node SDK.
//
// Usage:
//
//      export AUDIOCESS_API_KEY=sk-ac-...
//      # optional: point at the Test environment instead of production
//      # export AUDIOCESS_BASE_URL=https://audiocess.app/api/v1
//      pnpm dlx tsx examples/quickstart/index.ts                       # uses bundled sample.mp3
//      pnpm dlx tsx examples/quickstart/index.ts --input podcast.mp3 --output output.wav
//
// The example doubles as a smoke test for the published SDK surface: the
// umbrella release script (scripts/src/release-sdks.ts) type-checks it on
// every release so we catch breaking changes before they ship.
//
// The bundled `sample.mp3` is a 1-second 440 Hz sine wave generated with
// ffmpeg/lame (public domain) — the same fixture used by the SDK's smoke
// script. It lets the example run end-to-end with just an API key.
//
// In your own project, install the published package and replace the relative
// import below with:
//
//      import { AudioCess, AudioCessError } from "@audiocess/sdk";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Buffer } from "node:buffer";
import { AudioCess, AudioCessError, type AudioFormat } from "../../src/index.js";

const DEFAULT_INPUT = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "sample.mp3",
);

interface Args {
  input: string;
  output: string;
  format: AudioFormat;
  sampleRate: number;
  timeoutMs: number;
}

function parseArgs(argv: string[]): Args {
  const out: Args = {
    input: DEFAULT_INPUT,
    output: "output.wav",
    format: "wav",
    sampleRate: 48_000,
    timeoutMs: 5 * 60_000,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`Missing value for ${a}`);
      return v;
    };
    switch (a) {
      case "--input": case "-i": out.input = next(); break;
      case "--output": case "-o": out.output = next(); break;
      case "--format": case "-f": out.format = next() as AudioFormat; break;
      case "--sample-rate": case "-r": out.sampleRate = parseInt(next(), 10); break;
      case "--timeout": case "-t": out.timeoutMs = parseInt(next(), 10) * 1000; break;
      case "--help": case "-h":
        printHelp();
        process.exit(0);
      default:
        throw new Error(`Unknown flag: ${a}`);
    }
  }
  return out;
}

function printHelp(): void {
  console.log(
    "Usage: tsx examples/quickstart/index.ts [options]\n" +
      "  -i, --input <path>        Input audio file (default: bundled sample.mp3)\n" +
      "  -o, --output <path>       Output file path  (default: output.wav)\n" +
      "  -f, --format <fmt>        Output format     (default: wav)\n" +
      "  -r, --sample-rate <hz>    Sample rate in Hz (default: 48000)\n" +
      "  -t, --timeout <seconds>   Wait timeout      (default: 300)\n",
  );
}

function fatal(stage: string, err: unknown): never {
  if (err instanceof AudioCessError) {
    console.error(
      `${stage} failed: ${err.message} (code=${err.code}, status=${err.status ?? "-"})`,
    );
  } else {
    console.error(`${stage} failed:`, err);
  }
  process.exit(1);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  const apiKey = process.env.AUDIOCESS_API_KEY;
  if (!apiKey) {
    console.error("AUDIOCESS_API_KEY is required");
    process.exit(1);
  }
  const baseUrl = process.env.AUDIOCESS_BASE_URL;

  const af = new AudioCess({ apiKey, baseUrl });

  const data = readFileSync(args.input);
  console.log(`→ uploading ${args.input} (${data.length} bytes)`);
  let upJobId: string;
  try {
    const up = await af.jobs.upload({ data, filename: args.input });
    upJobId = up.job_id;
    console.log(`  job_id = ${upJobId}`);
  } catch (e) { fatal("upload", e); }

  console.log(`→ converting → ${args.format} @ ${args.sampleRate}Hz`);
  let convJobId: string;
  try {
    const conv = await af.jobs.convert(upJobId, {
      format: args.format,
      sample_rate: args.sampleRate,
    });
    convJobId = conv.job_id;
  } catch (e) { fatal("convert", e); }

  console.log(`→ waiting for job ${convJobId}`);
  try {
    const job = await af.jobs.waitFor(convJobId, { timeoutMs: args.timeoutMs });
    console.log(`  status = ${job.status}`);
  } catch (e) { fatal("wait", e); }

  console.log(`→ downloading → ${args.output}`);
  try {
    const blob = await af.jobs.download(convJobId);
    const buf = Buffer.from(await blob.arrayBuffer());
    writeFileSync(args.output, buf);
    console.log(`✓ wrote ${args.output} (${buf.length} bytes)`);
  } catch (e) { fatal("download", e); }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
