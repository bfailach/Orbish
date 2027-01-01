// Speech in, through the recognizers that run on this PC, and speech out, through
// the tutors' own voices or, failing those, the voices installed in Windows.

import { LANGUAGES } from "./languages.js";
import { takeDown, writeDown } from "./microphone.js";
import { tr } from "./texts.js";

export const ERRORS = {
  "no-speech": "I heard nothing. Try again.",
  "audio-capture": "No microphone was found. Check it in Windows Settings, Sound.",
  "in-use": "Another program is using the microphone. Close it and try again.",
  "failed-here": "Listening on this PC failed. Close Orbish, wait a minute and start it again. You can still type.",
  "not-allowed": "Orbish may not use the microphone. In Windows Settings, Privacy & security, Microphone, let desktop apps use it.",
};

let session = null; // { stop, abort } while listening
let here = {}; // "ready" for each language that is recognized on this PC
export const useOwnHearing = (states) => (here = states);
export const canListen = (id) => here[id] === "ready";

/** How the last attempt to listen ended, for the performance report. */
export let lastListening = "";

/** Loads the recognizer ahead of the first answer, if it has been downloaded. */
export function prepareListening(id, expecting = false) {
  if (canListen(id)) writeDown(id, new Blob(), undefined, expecting).catch((error) => console.warn(error));
}

/**
 * Records one utterance, which ends `pause` milliseconds after the last word.
 * handlers: onListening, onPartial(text), onHeard(text, recording), onError(message, problem), and
 * `expecting` if it answers an exercise.
 */
export function listen(id, pause, handlers) {
  stopSpeaking();
  cancelListening();
  const mine = {};
  const ifMine = (act) => (value) => session === mine && act(value);
  session = mine;
  takeAnswer(id, pause, mine, {
    expecting: handlers.expecting,
    onListening: ifMine(handlers.onListening),
    onPartial: ifMine(handlers.onPartial),
    onEnd: (heard, problem, recording) => {
      if (session !== mine) return;
      session = null;
      lastListening = `${id}: ${heard ? "understood" : problem}`;
      if (heard) handlers.onHeard(heard, recording);
      else handlers.onError(ERRORS[problem] ? tr(ERRORS[problem]) : tr`Speech recognition stopped (${problem}). Try again.`, problem);
    },
  });
}

const MICROPHONE = { NotAllowedError: "not-allowed", NotFoundError: "audio-capture", NotReadableError: "in-use" };

function takeAnswer(id, pause, mine, { expecting, onListening, onPartial, onEnd }) {
  const cancel = new AbortController();
  const finish = new AbortController();
  mine.stop = () => finish.abort();
  mine.abort = () => cancel.abort();
  takeDown(id, pause, { expecting, cancel: cancel.signal, finish: finish.signal, onListening, onPartial }).then(
    ({ text, recording }) => onEnd(text, "no-speech", recording),
    (error) => {
      if (!cancel.signal.aborted) console.warn(error);
      onEnd("", MICROPHONE[error.name] ?? "failed-here");
    },
  );
}

export const finishListening = () => session?.stop();

export function cancelListening() {
  const old = session;
  session = null;
  old?.abort();
}

export const isListening = () => session !== null;

// ---- Speaking ----------------------------------------------------------------

const normal = (tag) => tag.replace("_", "-").toLowerCase();

/** What stands for the tutors' voices on this PC in the saved settings: the app's first name. */
export const OWN = "Trevoci";
let own = false;
export const useOwnVoices = (ready) => (own = ready);

const windowsVoices = (id) => speechSynthesis.getVoices().filter((v) => normal(v.lang ?? "") === normal(LANGUAGES[id].speech));

/** The names of the voices for a language, best first. */
export const voiceNames = (id) => [...(own ? [OWN] : []), ...windowsVoices(id).map((v) => v.name)];

/** Calls back whenever the list of voices changes; it loads late. */
export const onVoices = (update) => speechSynthesis.addEventListener("voiceschanged", update);

// The first list is always empty: asking for it is what loads the voices.
const LOADING = 3000;
const loaded = new Promise((resolve) => {
  if (speechSynthesis.getVoices().length) return resolve();
  speechSynthesis.addEventListener("voiceschanged", resolve, { once: true });
  setTimeout(resolve, LOADING);
});

/** Loads the tutor's own voice ahead of the first sentence, if it is the one in use. */
export async function prepareVoice(id, voiceName) {
  await loaded;
  if (choices(id, voiceName)[0] === OWN) askHere({ language: id, text: "" }).catch((error) => console.warn(error));
}

const sentences = (text) => text.match(/[^.!?。！？…]+[.!?。！？…]*["'”’»]?\s*/g) ?? [text];

/**
 * Splits text into parts to be spoken one after another, so that the first can
 * be heard while the rest is prepared. A very short sentence, such as a
 * greeting, joins the next: alone it sounds clipped. While the text is still
 * arriving, only the parts that can no longer change are returned.
 */
export function phrases(text, complete = true) {
  const all = sentences(text);
  if (!complete) all.pop();
  const parts = [];
  let short = "";
  for (const sentence of all) {
    short += sentence;
    if (short.trim().length < (/\p{Script=Han}/u.test(short) ? 5 : 10)) continue;
    parts.push(short);
    short = "";
  }
  if (complete && short.trim()) parts.length ? (parts[parts.length - 1] += short) : parts.push(short);
  return parts;
}

// How long an utterance of a Windows voice may be, in letters. Longer ones are cut off by some voices.
const LONGEST = 180;

/** How many parts from `from` on fit into one utterance. Spoken together they have no gaps between them. */
export function together(parts, from) {
  const weight = (text) => text.length * (/\p{Script=Han}/u.test(text) ? 3 : 1);
  let count = 1;
  for (let size = weight(parts[from]); from + count < parts.length; count++) {
    size += weight(parts[from + count]);
    if (size > LONGEST) break;
  }
  return count;
}

// ---- The mouth ---------------------------------------------------------------

let shape = null; // tells how far the mouth is open while a voice sounds

/** How far the tutor's mouth is open now, from 0 to 1. */
export const openness = () => (shape ? Math.min(1, Math.max(0, shape())) : 0);

/** Follows the loudness of a WAV file that `player` plays. */
export function loudness(file, player) {
  const FRAME = 0.02;
  const view = new DataView(file);
  const rate = view.getUint32(24, true);
  const step = Math.round(rate * FRAME);
  const loud = [];
  for (let at = 44; at + 2 * step <= view.byteLength; at += 2 * step) {
    let sum = 0;
    for (let i = 0; i < step; i++) sum += view.getInt16(at + 2 * i, true) ** 2;
    loud.push(Math.sqrt(sum / step));
  }
  const full = [...loud].sort((a, b) => a - b)[Math.floor(loud.length * 0.95)] || 1;
  return () => (loud[Math.floor(player.currentTime / FRAME)] ?? 0) / full;
}

/**
 * A Windows voice does not give its sound, but may tell when each word begins.
 * Until the first word is told, the mouth moves in a likely rhythm.
 */
function rhythm(rate) {
  const began = performance.now();
  const syllable = 0.2 / rate;
  let word = null; // { at, syllables }
  const move = () => {
    if (!word) {
      const t = ((performance.now() - began) / 1000) * rate;
      return Math.sin(2 * Math.PI * 0.45 * t + 1) < -0.93 ? 0 : 0.5 + 0.5 * Math.sin(2 * Math.PI * 4.4 * t + 1.4 * Math.sin(3.1 * t));
    }
    const at = (performance.now() - word.at) / 1000 / syllable;
    if (at >= word.syllables) return 0;
    // Every syllable opens the mouth, the first of a word the most.
    return 0.2 + 0.8 * Math.sin(Math.PI * (at % 1)) * (at < 1 ? 1 : 0.75);
  };
  const onWord = (text) => {
    const count = /\p{Script=Han}/u.test(text) ? text.length : (text.match(/[aeiouyàâæèéêëìîïòôœùûü]+/gi)?.length ?? 1);
    word = { at: performance.now(), syllables: Math.max(1, count) };
  };
  return { move, onWord };
}

let turn = 0;
let silence = () => {}; // stops whatever is sounding now
let making = null;

export function stopSpeaking() {
  turn++;
  making?.abort();
  shape = null;
  speechSynthesis.cancel();
  silence();
}

/** The voices to try, in order: the chosen one, then the best of the others. */
function choices(id, voiceName) {
  const names = voiceNames(id);
  return names.includes(voiceName) ? [voiceName, ...names.filter((name) => name !== voiceName)] : names;
}

/** Speaks a whole text. Resolves as `startSpeaking` does. */
export function speak(text, id, options) {
  const speech = startSpeaking(id, options);
  speech.update(text, true);
  return speech.result;
}

/**
 * Speaks a text that may still be arriving. Call `update` with all of the text
 * so far. `result` resolves "done", "stopped", "failed" or "missing" (no voice
 * for the language). `onPart` receives where in the text each part begins, when it is heard.
 */
export function startSpeaking(id, { rate, voiceName, onStart = () => {}, onPart = () => {} }) {
  stopSpeaking();
  const mine = turn;
  const { signal } = (making = new AbortController());
  const parts = [];
  const made = []; // the sound of each part in the tutor's own voice, or a promise of it
  let playing = 0;
  let names = null;
  let taken = 0;
  let complete = false;
  let wake = () => {};

  /** Makes the sound of the next parts as soon as their words are known, so that no part waits for it. */
  const makeAhead = () => {
    if (names?.[0] !== OWN || signal.aborted) return;
    for (let i = playing; i < Math.min(parts.length, playing + 1 + AHEAD); i++) {
      if (made[i]) continue;
      made[i] = makeHere(parts[i], id, rate, signal);
      made[i].catch(() => {}); // reported when it is awaited
    }
  };

  const update = (text, isComplete = false) => {
    if (complete || turn !== mine) return;
    for (const part of phrases(text.slice(taken), isComplete)) {
      parts.push(part);
      taken += part.length;
    }
    complete = isComplete;
    makeAhead();
    wake();
  };
  /** Waits for a part to be known. Resolves undefined after the last. */
  const partAt = async (i) => {
    while (i >= parts.length && !complete && turn === mine) await new Promise((resolve) => (wake = resolve));
    return parts[i];
  };
  signal.addEventListener("abort", () => wake());

  let started = false;
  const starts = () => {
    if (started || turn !== mine) return;
    started = true;
    onStart();
  };

  const heard = (i) => () => {
    if (turn !== mine) return;
    starts();
    onPart(parts.slice(0, i).join("").length);
  };

  const run = async () => {
    await loaded;
    names = choices(id, voiceName);
    if (!names.length) return "missing";
    for (let i = 0; ; ) {
      playing = i;
      const part = await partAt(i);
      if (turn !== mine) return "stopped";
      if (part === undefined) return "done";
      let count = 1;
      try {
        if (names[0] === OWN) {
          makeAhead();
          await playHere(made[i], rate, signal, heard(i));
          made[i] = null; // the sound is large
        } else {
          count = together(parts, i);
          await playInWindows(parts.slice(i, i + count).join(""), windowsVoices(id).find((v) => v.name === names[0]), rate, heard(i));
        }
        i += count;
      } catch (error) {
        if (turn !== mine) return "stopped";
        console.warn(names[0], error);
        names.shift();
        if (!names.length) return "failed";
      }
      if (turn !== mine) return "stopped";
    }
  };
  return { update, result: run() };
}

// How long a Windows voice may take before it makes a sound.
const PATIENCE = 6000;

const playInWindows = (text, voice, rate, onPlaying) =>
  new Promise((resolve, reject) => {
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = rate;
    const late = setTimeout(() => {
      speechSynthesis.cancel();
      reject(new Error("the voice did not start"));
    }, PATIENCE);
    const over = (settle) => (value) => {
      clearTimeout(late);
      shape = null;
      settle(value);
    };
    u.onstart = () => {
      clearTimeout(late);
      const { move, onWord } = rhythm(rate);
      shape = move;
      u.onboundary = (event) => event.name === "word" && onWord(text.substr(event.charIndex, event.charLength || text.slice(event.charIndex).search(/\s|$/)));
      onPlaying();
    };
    u.onend = over(resolve);
    u.onerror = over((event) => reject(new Error(event?.error ?? "the voice failed")));
    silence = over(resolve);
    playInWindows.current = u; // the engine forgets utterances that nothing refers to
    speechSynthesis.speak(u);
  });

/** Plays what the microphone took down: 16-bit samples, 16000 a second. The silence around the words is left out. */
export async function playRecording(recording) {
  stopSpeaking();
  const mine = turn;
  const samples = spokenPart(new Int16Array(await recording.arrayBuffer()));
  if (turn !== mine) return;
  const url = URL.createObjectURL(new Blob([wavHeader(samples.length), samples], { type: "audio/wav" }));
  const player = new Audio(url);
  await new Promise((resolve) => {
    player.onended = player.onerror = resolve;
    silence = () => {
      player.pause();
      resolve();
    };
    player.play().catch(resolve);
  });
  URL.revokeObjectURL(url);
}

const HEARD_RATE = 16000;

/** Cuts off what lies more than a moment before the first and after the last loud sound. */
export function spokenPart(samples) {
  const step = HEARD_RATE / 50;
  const loud = [];
  for (let at = 0; at < samples.length; at += step) {
    let sum = 0;
    for (const s of samples.subarray(at, at + step)) sum += s * s;
    loud.push(Math.sqrt(sum / step));
  }
  const enough = Math.max(...loud) * 0.12;
  const first = loud.findIndex((x) => x >= enough);
  const last = loud.findLastIndex((x) => x >= enough);
  const around = 12; // steps, about a quarter of a second
  return samples.slice(Math.max(0, first - around) * step, (last + 1 + around) * step);
}

function wavHeader(length) {
  const view = new DataView(new ArrayBuffer(44));
  const word = (at, text) => [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  word(0, "RIFF");
  view.setUint32(4, 36 + length * 2, true);
  word(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // plain samples
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, HEARD_RATE, true);
  view.setUint32(28, HEARD_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, "data");
  view.setUint32(40, length * 2, true);
  return view;
}

const askHere = (body, signal) =>
  fetch("/speak", { method: "POST", headers: { "content-type": "application/json", "x-orbish": "1" }, body: JSON.stringify(body), signal });

const AHEAD = 2; // parts that are made while another one plays

async function makeHere(text, id, rate, signal) {
  const response = await askHere({ language: id, text, speed: rate }, signal);
  if (!response.ok) throw new Error(`speaking failed: ${response.status}`);
  return response.blob();
}

async function playHere(making, rate, signal, onPlaying) {
  const sound = await making;
  if (signal.aborted) return;
  const url = URL.createObjectURL(sound);
  const player = new Audio(url);
  const move = await sound.arrayBuffer().then((file) => loudness(file, player)).catch(() => rhythm(rate).move);
  if (signal.aborted) return URL.revokeObjectURL(url);
  try {
    await new Promise((resolve, reject) => {
      player.onplaying = () => {
        shape = move;
        onPlaying();
      };
      player.onended = resolve;
      player.onerror = () => reject(new Error("the sound could not be played"));
      silence = () => {
        player.pause();
        resolve();
      };
      player.play().catch(reject);
    });
  } finally {
    if (shape === move) shape = null;
    URL.revokeObjectURL(url);
  }
}
