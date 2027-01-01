// Recognizes speech on this PC, so that no recording leaves it. One model finds
// the speech in a recording, because those that write it down invent words when
// they are given silence.

import { copyFile, readFile, writeFile } from "node:fs/promises";
import { cpus } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import * as voices from "./voices.mjs";
import { sameWords, units } from "./web/compare.js";

const RELEASES = "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/";

const CHINESE = {
  name: "hearing",
  url: RELEASES + "sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17.tar.bz2",
  size: 163002883,
  sum: "7d1efa2138a65b0b488df37f8b89e3d91a60676e416f515b952358d83dfd347e",
  settings: {
    // Numbers stay in characters, as the tutor writes them.
    senseVoice: { model: "hearing/model.int8.onnx", language: "zh", useInverseTextNormalization: 0 },
    tokens: "hearing/tokens.txt",
  },
};
// Knows 25 European languages and cannot be told which one it hears.
const EUROPEAN = {
  name: "hearing-european",
  url: RELEASES + "sherpa-onnx-nemo-parakeet-tdt-0.6b-ultra-int8.tar.bz2",
  size: 487805035,
  sum: "daf0c8a415d98707b4d0815387d9fce02449725710f7447062578a5dd823d50b",
  settings: {
    transducer: { encoder: "hearing-european/encoder.int8.onnx", decoder: "hearing-european/decoder.int8.onnx", joiner: "hearing-european/joiner.int8.onnx" },
    tokens: "hearing-european/tokens.txt",
    modelType: "nemo_transducer",
  },
};
const MODELS = { it: EUROPEAN, fr: EUROPEAN, zh: CHINESE };
const DETECTOR = "silero_vad.onnx";

const RATE = 16000; // samples a second
const WINDOW = 512; // the detector takes samples in portions of this size
const BEFORE = 0.3 * RATE; // kept before the first speech found, which is noticed late
const AFTER = 0.3 * RATE;

/** Call after `voices.prepare`, which chooses the working folder. */
export const prepare = (folder) => copyFile(fileURLToPath(new URL(DETECTOR, import.meta.url)), join(folder, DETECTOR));

export const knows = (language) => Object.hasOwn(MODELS, language);

/** "ready", "missing" or "unavailable", for each language. */
export const states = () =>
  Object.fromEntries(Object.entries(MODELS).map(([language, model]) => [language, !voices.speech ? "unavailable" : voices.installed(model) ? "ready" : "missing"]));

export const install = (language, report, signal) => voices.install(report, signal, [MODELS[language]]);

let detector;
let recognizer; // a promise of the one in use; the other is let go, to save memory
let loaded;

// How many ways of understanding a short answer are followed at once. It has to be
// many, or an unlikely word is dropped before its hint can count. In long speech that is slow.
const WAYS = 30;
const HINTS = "hearing-european/hints.vocab";

/**
 * For an answer whose words are known, the European model is loaded in another way, in
 * which it can be given a hint. Both at once would take too much memory.
 */
function recognizerFor(language, hinted = false) {
  const model = MODELS[language];
  const wanted = hinted && model === EUROPEAN ? "hinted" : model.name;
  if (loaded === wanted) return recognizer;
  loaded = wanted;
  const mine = load(model, wanted === "hinted");
  recognizer = mine;
  mine.catch(() => {
    if (recognizer === mine) loaded = undefined;
  });
  return mine;
}

async function load(model, hinted) {
  if (hinted) await writeFile(HINTS, vocabulary(await readFile("hearing-european/tokens.txt", "utf8")));
  return voices.speech.OfflineRecognizer.createAsync({
    featConfig: { sampleRate: RATE, featureDim: 80 },
    modelConfig: { ...model.settings, numThreads: Math.min(Math.max(cpus().length >> 1, 1), 4), provider: "cpu", ...(hinted && { modelingUnit: "bpe", bpeVocab: HINTS }) },
    ...(hinted && { decodingMethod: "modified_beam_search", maxActivePaths: WAYS }),
  });
}

/**
 * Tells how a hint is cut into the pieces that the model writes: into the longest ones, as
 * the model itself does. With the list that comes with it, "Oui" becomes "O" and "ui".
 */
export const vocabulary = (tokens) =>
  tokens.trimEnd().split("\n").map((line) => {
    const piece = line.slice(0, line.lastIndexOf(" "));
    return `${piece}\t${[...piece].length ** 2 / 10 - 20}\n`;
  }).join("");

const makeDetector = () =>
  new voices.speech.Vad({
    sileroVad: { model: DETECTOR, threshold: 0.5, minSpeechDuration: 0.1, minSilenceDuration: 0.1, windowSize: WINDOW, maxSpeechDuration: 120 },
    sampleRate: RATE,
    numThreads: 1,
    provider: "cpu",
  }, 120);

/** Where speech begins and ends in a recording, in samples, or null if there is none. */
function findSpeech(samples) {
  detector ??= makeDetector();
  detector.reset();
  let first = -1;
  let last = -1;
  for (let at = 0; at + WINDOW <= samples.length; at += WINDOW) {
    detector.acceptWaveform(samples.subarray(at, at + WINDOW));
    if (!detector.isDetected()) continue;
    if (first < 0) first = at;
    last = at + WINDOW;
  }
  detector.clear();
  return first < 0 ? null : [first, last];
}

const samplesOf = (recording) => Float32Array.from({ length: recording.length >> 1 }, (_, i) => recording.readInt16LE(i * 2) / 32768);

let latest = { samples: new Float32Array(0) }; // what was decoded last, and the answer

const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/** What the recognizer makes of the speech in some sound, and where it lies: `from` and `to`, in samples. Null without speech. */
async function recognize(samples, language, expecting = false, hint = null) {
  const recognizer = await recognizerFor(language, expecting);
  const speech = findSpeech(samples);
  if (!speech) return null;
  const from = Math.max(speech[0] - BEFORE, 0);
  const words = samples.slice(from, speech[1] + AFTER);
  const decode = (hint) => {
    const stream = hint ? recognizer.createStream(hint) : recognizer.createStream();
    stream.acceptWaveform({ samples: words, sampleRate: RATE });
    return recognizer.decodeAsync(stream);
  };
  // While the learner is silent, the same words come again and again. They are decoded once.
  if (latest.recognizer !== recognizer || !same(latest.samples, words)) {
    const answer = decode();
    latest = { recognizer, samples: words, answer };
    answer.catch(() => (latest = { samples: new Float32Array(0) }));
  }
  return { ...(await latest.answer), hinted: hint && (await decode(hint)), from, to: speech[1] };
}

/**
 * Writes down a recording: 16-bit samples, 16000 a second. `silence` is how many
 * milliseconds have passed since the last speech. An empty recording only loads
 * the model. `expecting` is for short answers that `fit` may have to judge.
 */
export async function hear(recording, language, expecting = false) {
  const samples = samplesOf(recording);
  const heard = await recognize(samples, language, expecting);
  if (!heard) return { text: "", silence: 0 };
  return { text: isForeign(heard.text, language) ? "" : heard.text.trim(), silence: Math.round(((samples.length - heard.to) / RATE) * 1000) };
}

/** The Chinese characters in a recording, as [character, second], beside its sound from just before the first to just after the last. */
export async function hearCharacters(recording) {
  const samples = samplesOf(recording);
  const heard = await recognize(samples, "zh");
  if (!heard) return { samples: new Float32Array(0), characters: [] };
  const characters = heard.tokens.flatMap((token, i) => (token.match(/\p{Script=Han}/gu) ?? []).map((character) => [character, heard.timestamps[i]]));
  return { samples: samples.slice(heard.from, heard.to + AFTER), characters };
}

const BONUS = 8; // for each piece of the hint, enough for it to win if the sound allows it at all

/** The words of a sentence as a hint, in parts, because the recognizer puts commas between them. */
export const hintFor = (sentence) =>
  sentence.normalize("NFC").replaceAll("’", "'").split(/[^\p{L}\p{M}\p{N}'\s-]+/u).map((part) => part.trim()).filter(Boolean)
    .flatMap((part) => [...new Set([part, part[0].toUpperCase() + part.slice(1), part[0].toLowerCase() + part.slice(1)])])
    .map((part) => `${part} :${BONUS}`).join("/");

const likelihood = (heard) => heard.ys_log_probs.reduce((sum, x) => sum + x, 0);

/**
 * How much worse the expected Italian or French sentence explains a recording than what was
 * heard freely: 0 is as well, and more is worse. Infinity if it does not explain it at all.
 */
export async function distance(recording, language, expected) {
  const heard = await recognize(samplesOf(recording), language, true, hintFor(expected));
  if (!heard || !sameWords(heard.hinted.text, expected, language)) return Infinity;
  return Math.max(0, likelihood(heard) - likelihood(heard.hinted));
}

const CLOSE = 2; // so near that the word was said. Of 163 wrong words in the tests, 3 came as near.
const POSSIBLE = 12; // so near that it is fairer to ask again

/**
 * Whether a recording can be the expected Italian or French: "yes", "maybe" or "no". Only for a
 * word on its own. In a sentence the hint covers up a wrong ending or article, and there
 * the words around it are enough for the recognizer to do without.
 */
export async function matches(recording, language, expected) {
  if (units(expected, language).length !== 1) return "no";
  const far = await distance(recording, language, expected);
  return far <= CLOSE ? "yes" : far <= POSSIBLE ? "maybe" : "no";
}

// A short, unclear word can come out in another alphabet. With more to go on, the same speech usually does not.
export const isForeign = (text, language) => language !== "zh" && /[^\P{L}\p{Script=Latin}]/u.test(text);
