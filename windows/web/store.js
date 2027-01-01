// All learning data, kept in one JSON file on this PC.

import { sameWords } from "./compare.js";
import { CORRECTED } from "./course.js";
import { localDay } from "./days.js";
import { LANGUAGES } from "./languages.js";
import { emptyMemory, fromLanguages } from "./memory.js";

export { localDay };

const DAY = 86_400_000;
// Days until a card returns, by how many times in a row it was known.
const INTERVALS = [0, 1, 3, 7, 16, 35, 80];
/** Practices passed, each on a later day, after which a mistake counts as put right. */
export const PASSES = 3;

const emptyLanguage = () => ({
  level: null, // of free talking
  lessonLevel: null, // where the lessons start
  lessons: {}, // by id: { learned, done } as times, and `phrases` if the model wrote them
  plan: null, // today's, from plan.js
  goal: "",
  mistakes: [], // { pattern, said, better }, and once practised: passed (how often), due
  settled: [], // mistakes put right by practice
  people: [], // met in encounters: { name, role, met: [{ at, title, memory }] }
  focus: "",
  cards: [],
  reported: [], // phrases that seem wrong, and rest until they are put back: { front, back, pinyin, at }
  storyLevel: null, // of the stories, if it was chosen
  stories: {}, // by id: { heard, told } as times
  sessions: [],
  ongoing: null, // the conversation in progress, in case Orbish is closed before it ends
  unwritten: [], // finished conversations whose recaps have not been written yet, oldest first
});

const empty = () => ({
  version: 1,
  current: "it",
  tongue: "en", // the language of the app itself, from texts.js
  welcomed: false, // the first questions have been answered
  topics: [], // of interest, from course.js
  minutes: 15, // to learn each day
  sparks: 0, // the app's own money, from shop.js
  owned: [], // what it bought
  look: {}, // what the orb has on, by kind
  rewardedDay: null, // the last day on which the daily minutes were rewarded
  model: "gemma4:12b",
  rate: 0.9,
  handsFree: false,
  sounds: true, // for right and wrong answers
  motion: true, // the light and outline of the orb
  lights: true, // the halo behind the screens
  pause: 1500, // milliseconds of silence that end an answer
  translations: true,
  voices: {}, // chosen voice name by language
  memory: emptyMemory(), // what Orby remembers of the learner, in every language, from memory.js
  languages: Object.fromEntries(Object.keys(LANGUAGES).map((id) => [id, emptyLanguage()])),
});

/**
 * Whether the lists of `saved` are lists and its groups are groups, as in `model`. Anything else
 * would stop the first screen that reads it. What is missing is fine: `merge` fills it in.
 */
const fits = (saved, model) => Object.entries(model).every(([key, value]) => {
  const mine = saved[key];
  if (mine === undefined || value === null || typeof value !== "object") return true;
  return Array.isArray(value) ? Array.isArray(mine) : mine !== null && typeof mine === "object" && !Array.isArray(mine);
});

function merge(saved) {
  const base = empty();
  if (!fits(saved, base) || !fits(saved.memory ?? {}, base.memory) || !Object.keys(LANGUAGES).every((id) => fits(saved.languages?.[id] ?? {}, emptyLanguage()))) throw new Error("the data is damaged");
  const state = { ...base, ...saved, languages: base.languages, memory: saved.memory ? { ...base.memory, ...saved.memory } : fromLanguages(saved.languages ?? {}) };
  for (const id of Object.keys(LANGUAGES)) {
    const mine = (state.languages[id] = { ...emptyLanguage(), ...saved.languages?.[id] });
    // Up to 0.22 only one conversation could wait for its recap.
    const { pending } = mine;
    delete mine.pending;
    delete mine.facts; // they are in the memory now
    if (pending) mine.unwritten = [...mine.unwritten, pending];
    // Cards made from a phrase of the course that was wrong take over the right one.
    mine.cards = mine.cards.map((c) => (Object.hasOwn(CORRECTED, c.front) ? { ...c, ...CORRECTED[c.front] } : c));
  }
  return state;
}

export let state = empty();

export async function load() {
  const response = await fetch("/data");
  if (!response.ok) throw new Error("the data file could not be read");
  if (response.status !== 204) state = parse(await response.text());
}

let onSaveError = () => {};
export const whenSaveFails = (handler) => (onSaveError = handler);

let saving = Promise.resolve();

/** Saves in order, so an older state never replaces a newer one. Resolves to whether it worked. A failure is also told. */
export function save() {
  const body = JSON.stringify(state);
  return (saving = saving
    .then(() => fetch("/data", { method: "PUT", headers: { "x-orbish": "1" }, body }))
    .then((response) => {
      if (!response.ok) throw new Error(`saving failed: ${response.status}`);
      return true;
    })
    .catch((error) => {
      console.warn(error);
      onSaveError();
      return false;
    }));
}

export const lang = () => state.languages[state.current];

/** What the model is told about the learner, in the current language. */
export const learner = (target = lang()) => ({ ...target, topics: state.topics, facts: state.memory.facts });

export const exportData = () => JSON.stringify(state);

function parse(text) {
  const data = JSON.parse(text);
  if (data?.version !== 1 || !data.languages) throw new Error("not an Orbish backup");
  return merge(data);
}

export function importData(text) {
  state = parse(text);
  return save();
}

export function reset() {
  state = empty();
  return save();
}

// ---- Copies ----------------------------------------------------------------------

async function askCopies(path, method = "GET") {
  await saving;
  const response = await fetch(path, { method, headers: { "x-orbish": "1" } });
  if (!response.ok) throw new Error(`the copies failed: ${response.status}`);
  return response;
}

/** The copies that Orbish keeps by itself, newest first: { name, day }. */
export const copies = async () => (await askCopies("/copies")).json();
export const readCopy = async (name) => (await askCopies(`/copy?${new URLSearchParams({ name })}`)).text();

/** Puts a backup in the place of the data, which is kept among the copies. Rejects, and changes nothing, if it is no backup or that fails. */
export async function restore(text) {
  parse(text);
  await askCopies("/copies", "POST");
  return importData(text);
}

/** Starts anew. What was there is kept among the copies. */
export async function startAnew() {
  await askCopies("/copies", "POST");
  return reset();
}

/** Erases everything, the copies too. */
export async function erase() {
  if (await reset()) await askCopies("/copies", "DELETE");
}

/** Midnight at the start of the local day, `days` from now. */
function dayStart(days, now) {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days).getTime();
}

export function addCards(target, cards, now = Date.now()) {
  const known = new Set(target.cards.map((c) => c.front));
  for (const card of cards) {
    if (!card.front || known.has(card.front)) continue;
    known.add(card.front);
    target.cards.push({ ...card, id: `${now}-${target.cards.length}`, streak: 0, due: now });
  }
}

/** Keeps the phrases of a lesson. They have just been recalled, so they return tomorrow. */
export function addPhrases(target, phrases, now = Date.now()) {
  const before = target.cards.length;
  addCards(target, phrases.map(({ english, answer, pinyin }) => ({ front: answer, ...(pinyin && { pinyin }), back: english, example: "" })), now);
  for (const card of target.cards.slice(before)) gradeCard(card, true, now);
}

/** Keeps words of a story. They were only met, not recalled, so they return tomorrow as new cards. */
export function addWords(target, words, now = Date.now()) {
  const before = target.cards.length;
  addCards(target, words, now);
  for (const card of target.cards.slice(before)) card.due = dayStart(1, now);
}

export const isReported = (target, front) => target.reported.some((x) => x.front === front);

export function report(target, { front, back, pinyin }, now = Date.now()) {
  if (!isReported(target, front)) target.reported.push({ front, back, ...(pinyin && { pinyin }), at: now });
}

export const putBack = (target, front) => (target.reported = target.reported.filter((x) => x.front !== front));

/** Every reported phrase as text, one a line, to be passed on. */
export const reportText = () =>
  Object.entries(state.languages).flatMap(([id, l]) => l.reported.map((x) => [LANGUAGES[id].name, x.back, x.front, x.pinyin, localDay(x.at)].filter(Boolean).join(" | "))).join("\n");

export const dueCards = (target, now = Date.now()) =>
  target.cards.filter((c) => c.due <= now && !isReported(target, c.front)).sort((a, b) => a.due - b.due);

export function gradeCard(card, knew, now = Date.now()) {
  card.streak = knew ? Math.min(card.streak + 1, INTERVALS.length - 1) : 0;
  card.due = knew ? dayStart(INTERVALS[card.streak], now) : now;
}

const sameMistake = (a, b, id) => a.pattern.toLowerCase() === b.pattern.toLowerCase() || sameWords(a.better, b.better, id);

/** Takes over a newly written list of mistakes, with the practice already done on those that stay. */
export function updateMistakes(target, mistakes, id) {
  const old = target.mistakes;
  target.mistakes = mistakes.map((m) => {
    const { passed, due } = old.find((o) => sameMistake(o, m, id)) ?? {};
    return { ...m, ...(passed && { passed, due }) };
  });
}

export const dueMistakes = (target, now = Date.now()) => target.mistakes.filter((m) => (m.due ?? 0) <= now);

/**
 * Records a practice. Returns { counted, settled, passed, due }: it does not count before
 * the day it is due, and the mistake is settled, or put right, after enough passes.
 */
export function gradeMistake(target, mistake, passed, id, now = Date.now()) {
  // A recap may have written the list anew in the meantime.
  const mine = target.mistakes.find((m) => sameMistake(m, mistake, id));
  if (!mine || (mine.due ?? 0) > now) return { counted: false, settled: false };
  mine.passed = passed ? (mine.passed ?? 0) + 1 : 0;
  mine.due = passed ? dayStart(INTERVALS[mine.passed], now) : now;
  if (mine.passed < PASSES) return { counted: true, settled: false, passed: mine.passed, due: mine.due };
  target.mistakes.splice(target.mistakes.indexOf(mine), 1);
  target.settled.push({ pattern: mine.pattern, better: mine.better, at: now });
  return { counted: true, settled: true };
}

/** Keeps what a person met in an encounter knows about the learner. */
export function remember(target, { name, role }, meeting) {
  let person = target.people.find((p) => p.name === name);
  if (!person) target.people.push((person = { name, role, met: [] }));
  person.met.push(meeting);
}

/** Days in a row with something finished, in any language, up to today or yesterday. */
export function streak(now = Date.now()) {
  const days = new Set(
    Object.values(state.languages).flatMap((l) => l.sessions.filter((s) => s.finished !== false).map((s) => localDay(s.at))),
  );
  let offset = days.has(localDay(now)) ? 0 : -1;
  let count = 0;
  while (days.has(localDay(dayStart(offset, now)))) {
    count += 1;
    offset -= 1;
  }
  return count;
}

export const minutesSince = (target, days, now = Date.now()) =>
  Math.round(target.sessions.filter((s) => s.at >= now - days * DAY).reduce((n, s) => n + s.minutes, 0));

/** Minutes learned today, in all languages. */
export const minutesToday = (now = Date.now()) =>
  Math.round(Object.values(state.languages).flatMap((l) => l.sessions).filter((s) => localDay(s.at) === localDay(now)).reduce((n, s) => n + s.minutes, 0));
