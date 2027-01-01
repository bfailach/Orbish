// The tutors' voices, which run on this PC. The voice models are downloaded
// once, from the releases of the speech library, sherpa-onnx, and checked
// against the checksums below.

import { createHash } from "node:crypto";
import { createWriteStream, existsSync } from "node:fs";
import { mkdir, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { Worker } from "node:worker_threads";
import { cpus } from "node:os";

const RELEASES = "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/";

const MODELS = [
  { name: "supertonic", url: RELEASES + "sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2", size: 128774318, sum: "82fa96f91c4ef8abaae3a14a3f4153facf88bed821d1f7331cec2700f432c427" },
  { name: "kokoro11", url: RELEASES + "kokoro-multi-lang-v1_1.tar.bz2", size: 364828737, sum: "6875844c082121da6e448dcb1e7f22f579042589e48611907a7d4913e88bed62" },
];
const FORMER = ["french", "kokoro"]; // what the voices before 0.16.0 were kept in

const supertonic = {
  supertonic: {
    durationPredictor: "supertonic/duration_predictor.int8.onnx",
    textEncoder: "supertonic/text_encoder.int8.onnx",
    vectorEstimator: "supertonic/vector_estimator.int8.onnx",
    vocoder: "supertonic/vocoder.int8.onnx",
    ttsJson: "supertonic/tts.json",
    unicodeIndexer: "supertonic/unicode_indexer.bin",
    voiceStyle: "supertonic/voice.bin",
  },
};

// `how` is what the voice needs to know for each sentence. More steps sound better and take longer.
const TUTORS = {
  it: { model: supertonic, how: { sid: 1, numSteps: 8, extra: { lang: "it" } } },
  fr: { model: supertonic, how: { sid: 7, numSteps: 8, extra: { lang: "fr" } } },
  zh: {
    model: {
      kokoro: {
        model: "kokoro11/model.onnx",
        voices: "kokoro11/voices.bin",
        tokens: "kokoro11/tokens.txt",
        dataDir: "kokoro11/espeak-ng-data",
        lexicon: "kokoro11/lexicon-us-en.txt,kokoro11/lexicon-zh.txt",
      },
    },
    rules: "kokoro11/date-zh.fst,kokoro11/number-zh.fst,kokoro11/phone-zh.fst",
    how: { sid: 20 },
  },
};

let folder;
export let speech; // the speech library, or undefined if it does not load here

/** The folder becomes the working folder, because the library cannot open paths with accents in them. */
export async function prepare(path) {
  folder = path;
  await mkdir(folder, { recursive: true });
  process.chdir(folder);
  try {
    speech = (await import("sherpa-onnx-node")).default;
  } catch (error) {
    console.error("The tutors' own voices are not available:", error.message);
  }
}

export const installed = ({ name }) => existsSync(join(folder, name));

/** "ready", "missing" or "unavailable". */
export const state = () => (!speech ? "unavailable" : MODELS.every(installed) ? "ready" : "missing");

export const has = (language) => Object.hasOwn(TUTORS, language) && state() === "ready";

// ---- Download ------------------------------------------------------------------

let installing = false;

export async function install(report, signal, models = MODELS) {
  if (installing) return report({ error: "another download is still running" });
  installing = true;
  try {
    const progress = (model, completed) => report({ digest: model.name, total: model.size, completed });
    for (const model of models) progress(model, installed(model) ? model.size : 0);
    for (const model of models) {
      if (!installed(model)) await fetchModel(model, model.url, (done) => progress(model, done), signal);
    }
    if (models === MODELS) for (const name of FORMER) await rm(join(folder, name), { recursive: true, force: true });
  } finally {
    installing = false;
  }
}

export async function fetchModel({ name, sum }, url, onProgress, signal) {
  const archive = join(folder, `${name}.tar.bz2`);
  const partial = join(folder, `${name}.part`);
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const hash = createHash("sha256");
  let done = 0;
  let shown = 0;
  try {
    await pipeline(
      Readable.fromWeb(response.body),
      async function* (parts) {
        for await (const part of parts) {
          hash.update(part);
          done += part.length;
          if (Date.now() - shown > 300) {
            shown = Date.now();
            onProgress(done);
          }
          yield part;
        }
      },
      createWriteStream(archive),
      { signal },
    );
    onProgress(done);
    const got = hash.digest("hex");
    if (got !== sum) throw new Error(`${url}: unexpected contents, checksum ${got}`);
    // Unpack beside the final place, and move there only once complete.
    await rm(partial, { recursive: true, force: true });
    await unpack(archive, partial);
    await rename(partial, join(folder, name));
  } finally {
    // Also after a download that was stopped: it starts anew, so what came is of no use.
    await rm(archive, { force: true });
    await rm(partial, { recursive: true, force: true });
  }
}

/** In a thread of its own, because it keeps a processor busy for about a minute. */
const unpack = (archive, to) =>
  new Promise((resolve, reject) => {
    const worker = new Worker(new URL("unpack.mjs", import.meta.url), { workerData: { archive, to } });
    worker.on("error", reject);
    worker.on("exit", (code) => (code === 0 ? resolve() : reject(new Error("unpacking stopped"))));
  });

// ---- Speaking --------------------------------------------------------------------

const engines = {};

const engineFor = (language) =>
  (engines[language] ??= speech.OfflineTts.createAsync({
    // Leave half of the processor for the window and the language model.
    model: { ...TUTORS[language].model, numThreads: Math.min(Math.max(cpus().length >> 1, 1), 8), provider: "cpu" },
    maxNumSentences: 1,
    ruleFsts: TUTORS[language].rules ?? "",
  }).catch((error) => {
    delete engines[language];
    throw error;
  }));

let turn = Promise.resolve();

/** The Mandarin voice reads Chinese characters best, so the character's name gets some. */
const readable = (language, text) => (language === "zh" ? text.replaceAll("Orby", "奥比") : text);

/** Resolves a WAV file, or null if there was nothing to say or nobody is waiting any more. */
export function say(language, text, speed, isGone) {
  const mine = turn.then(async () => {
    if (isGone()) return null;
    const engine = await engineFor(language);
    if (!text || isGone()) return null;
    const { samples, sampleRate } = await engine.generateAsync({
      text: readable(language, text),
      generationConfig: new speech.GenerationConfig({ ...TUTORS[language].how, speed: Math.min(Math.max(speed, 0.5), 1.5) }),
      enableExternalBuffer: false,
    });
    if (!samples.length) throw new Error("the voice produced nothing");
    return wav(trim(samples, sampleRate), sampleRate);
  });
  turn = mine.catch(() => {});
  return mine;
}

const LEAD = 0.05; // seconds of silence kept before the words
const TAIL = 0.3; // and after them: the pause between two sentences

/** Cuts the silence around the words. The Italian and French voices put over half a second at either end. */
export function trim(samples, rate) {
  const step = Math.round(rate / 100);
  const loud = [];
  for (let at = 0; at < samples.length; at += step) {
    let sum = 0;
    const end = Math.min(at + step, samples.length);
    for (let i = at; i < end; i++) sum += samples[i] ** 2;
    loud.push(Math.sqrt(sum / (end - at)));
  }
  const enough = loud.reduce((a, b) => Math.max(a, b), 0) * 0.01; // low, to keep a soft first or last sound
  if (!enough) return samples;
  const first = loud.findIndex((x) => x >= enough) * step;
  const last = (loud.findLastIndex((x) => x >= enough) + 1) * step;
  return samples.slice(Math.max(0, first - Math.round(LEAD * rate)), last + Math.round(TAIL * rate));
}

export function wav(samples, rate) {
  const file = Buffer.alloc(44 + samples.length * 2);
  file.write("RIFF", 0);
  file.writeUInt32LE(file.length - 8, 4);
  file.write("WAVEfmt ", 8);
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20); // plain samples
  file.writeUInt16LE(1, 22); // mono
  file.writeUInt32LE(rate, 24);
  file.writeUInt32LE(rate * 2, 28);
  file.writeUInt16LE(2, 32);
  file.writeUInt16LE(16, 34);
  file.write("data", 36);
  file.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) => file.writeInt16LE(Math.trunc(Math.min(Math.max(s, -1), 1) * 32767), 44 + i * 2));
  return file;
}
