# Quickstart — AudioCess Node SDK

A copy-paste-runnable script that exercises the full upload → convert → wait →
download flow against the real AudioCess API using the published
[`@audiocess/sdk`](https://www.npmjs.com/package/@audiocess/sdk) package.

It also doubles as a smoke check on the SDK's public surface: the umbrella
release script (`scripts/src/release-sdks.ts`) type-checks it on every release,
so a breaking change in the public API fails the build before anything ships.

## Run it

In your own project:

```bash
npm install @audiocess/sdk
```

Copy `index.ts` into your project and **first change the import** at the top
of the file from the in-repo path:

```ts
import { AudioCess, AudioCessError, type AudioFormat } from "../../src/index.js";
```

to the published package name:

```ts
import { AudioCess, AudioCessError, type AudioFormat } from "@audiocess/sdk";
```

(The file ships with a relative import so this repo can type-check it without
an npm install step.) Then run it:

```bash
export AUDIOCESS_API_KEY=sk-ac-...
# optional: point at the Test environment instead of production
# export AUDIOCESS_BASE_URL=https://audiocess.app/api/v1

# Uses the bundled sample.mp3 by default — runs end-to-end with just an API key.
npx tsx index.ts
# Or point at your own file:
npx tsx index.ts --input podcast.mp3 --output output.wav
```

From inside this repo:

```bash
cd lib/sdk-node
pnpm exec tsx examples/quickstart/index.ts
```

### Bundled sample

`sample.mp3` next to `index.ts` is a 1-second 440 Hz sine wave generated with
`ffmpeg` + `lame` and is in the **public domain**. It's the same fixture the
SDK's smoke script uses (`test/fixtures/sample.mp3`), and is bundled here so a
brand-new user can run the example with zero arguments. If you copy `index.ts`
into your own project, copy `sample.mp3` alongside it (or pass your own
`--input`).

### Flags

| Flag                | Default              | What it does                                     |
| ------------------- | -------------------- | ------------------------------------------------ |
| `-i, --input`       | bundled `sample.mp3` | Path to the audio file to upload.                |
| `-o, --output`      | `output.wav`   | Where to write the converted file.               |
| `-f, --format`      | `wav`          | Output format: `mp3`, `wav`, `flac`, `ogg`, …    |
| `-r, --sample-rate` | `48000`        | Output sample rate in Hz.                        |
| `-t, --timeout`     | `300`          | Wait timeout in seconds for the conversion.      |

## What it shows

- Constructing a client with `new AudioCess({ apiKey, baseUrl })` (and the
  optional `baseUrl` for the Test environment).
- Uploading a file with `jobs.upload({ data, filename })`.
- Queuing a conversion with `jobs.convert(jobId, { format, sample_rate })`.
- Polling to completion with `jobs.waitFor(jobId, { timeoutMs })`.
- Downloading the result with `jobs.download(jobId)`.
- Catching typed errors with `instanceof AudioCessError` so failures print the
  SDK's `code` and HTTP `status` instead of an opaque message.
