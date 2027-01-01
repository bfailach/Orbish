// What Orby remembers of the learner, and how it begins a conversation. A small model left to
// itself opens with the same few questions, so chance picks what to begin with, and what
// has been used rests until everything else has had its turn.

import { topicText } from "./course.js";
import { localDay } from "./days.js";
import { manner } from "./encounters.js";

const DAY = 86_400_000;
const MOST = { facts: 40, talks: 30, ahead: 8 };
const TOLD = 5; // how many of the last conversations the tutor is told about
const STALE = 30; // days after which it is too late to ask how something went
const ABOUT_KNOWN = 0.35; // how often a conversation begins with something known about the learner

export const emptyMemory = () => ({
  facts: [], // what is lasting about the learner, as short sentences, oldest first
  talks: [], // conversations with the tutor itself: { at, id (the language), memory, told (the same for the learner, if not in English) }
  ahead: [], // what to ask about next time: { at, text }
  begun: [], // what conversations began with, oldest first
});

// What a conversation can begin with. TOPIC is one of the learner's interests.
const ABOUT_TOPIC = [
  "the last time TOPIC made them laugh", "what they would show somebody who knows nothing about TOPIC", "something about TOPIC that they find overrated",
  "how TOPIC first came into their life", "who they share TOPIC with", "what they would try in TOPIC if nothing could go wrong",
  "something about TOPIC that annoys them", "a small thing to do with TOPIC that made a day better", "what they understood about TOPIC only later",
  "the strangest thing they have come across in TOPIC",
];
const ABOUT_LIFE = [
  "a sound they hear every morning", "the object on their table that has been there longest", "a shop in their street they would miss", "something they lost and never found",
  "a meal that went wrong", "what they do when they cannot sleep", "a place where they like to sit alone", "a rule at home when they were a child",
  "the last thing they repaired or failed to repair", "somebody who taught them something useful", "what is in their bag or pockets right now", "a word they like in any language",
  "a smell that brings back a place", "the best part of a rainy day", "something cheap that they love", "a journey that took far too long",
  "what they would do with a free Tuesday", "a neighbour worth telling about", "a habit they would like to lose", "an animal they have known",
  "something they have changed their mind about", "the view from their window", "a present they still remember", "what they were afraid of as a child",
  "the last time they were late", "something they can do that few people know about", "a party they wanted to leave", "what makes a Sunday a good one",
  "the oldest thing they own", "a stranger who was kind to them", "something they always forget", "a photo they would save",
];

const WAYS = [
  "Ask directly.",
  "First say in one short sentence how it is for you.",
  "Guess playfully what they will answer.",
  "Offer two possible answers to choose from.",
];

const any = (all, chance) => all[Math.floor(chance() * all.length)];

/** One of `all` that has not been used, or else the one whose use is longest ago. */
function unused(all, begun, chance) {
  const fresh = all.filter((x) => !begun.includes(x));
  return fresh.length ? any(fresh, chance) : [...all].sort((a, b) => begun.lastIndexOf(a) - begun.lastIndexOf(b))[0];
}

const daysAgo = (at, now) => Math.round((new Date(`${localDay(now)}T12:00`) - new Date(`${localDay(at)}T12:00`)) / DAY);

/** How long ago something was, in words for the model. */
export function ago(at, now = Date.now()) {
  const days = daysAgo(at, now);
  return days <= 0 ? "earlier today" : days === 1 ? "yesterday" : days < 14 ? `${days} days ago` : days < 60 ? `${Math.round(days / 7)} weeks ago` : `${Math.round(days / 30)} months ago`;
}

const askable = ({ at }, now) => daysAgo(at, now) <= STALE;

/** Whether the tutor talks as itself in a scene, rather than acting. Only then does it learn about the learner. */
export const asItself = (scene) => scene.id === "free" || scene.id === "story";

/**
 * Picks what a conversation begins with: { message, key, next }. `message` stands in for the
 * learner's arrival. The rest is for `hasBegun`, once the learner has answered.
 */
export function beginning(memory, scene, topics, now = Date.now(), chance = Math.random) {
  if (!asItself(scene)) return { message: `(The learner has just arrived. Greet them in one short line and ask your first question.${scene.person ? "" : ` This time the person you play is ${manner()}.`})` };
  const when = new Date(now).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  const hour = new Date(now).getHours();
  const start = (what, used) => ({ ...used, message: `(The learner has just arrived. It is ${when}, ${hour < 5 ? "at night" : hour < 12 ? "in the morning" : hour < 18 ? "in the afternoon" : "in the evening"}. Greet them in a few words, then ask the learner about ${what} Put it in simple words that suit their level, all of it in the language they are learning and nothing in English. Ask nothing else.)` });
  if (scene.id === "story") return start(`something that went wrong for them last week. ${any(WAYS.slice(0, 3), chance)}`);
  // On the day itself it is too early to ask how it went.
  const next = memory.ahead.findLast((x) => askable(x, now) && daysAgo(x.at, now) > 0);
  if (next && !scene.topic) return start(`what you noted ${ago(next.at, now)}: "${next.text}" Ask them how it went or how it stands now.`, { next });
  const facts = memory.facts.filter((x) => !memory.begun.includes(x));
  if (!scene.topic && facts.length && chance() < ABOUT_KNOWN) {
    const key = any(facts, chance);
    return start(`something you know about them: "${key}" Ask for a detail of it that you do not know yet.`, { key });
  }
  const topic = scene.topic ?? (topics.length && chance() < 0.5 ? any(topics, chance) : null);
  const key = unused(topic ? ABOUT_TOPIC : ABOUT_LIFE, memory.begun, chance);
  return start(`${topic ? key.replace("TOPIC", topicText(topic)) : key}. ${any(WAYS, chance)}`, { key });
}

/** Notes what a conversation began with, so that the next ones begin otherwise. */
export function hasBegun(memory, { key, next }) {
  if (key) memory.begun = [...memory.begun.filter((x) => x !== key), key].slice(-60);
  if (next) memory.ahead = memory.ahead.filter((x) => x !== next);
}

/** What the tutor is told about the learner, as lines of its instructions. `waiting` are conversations without a recap yet. */
export function notes(memory, id, waiting = [], now = Date.now()) {
  const talks = memory.talks.filter((t) => t.id === id).slice(-TOLD).map((t) => `${ago(t.at, now)}: ${t.memory}`);
  for (const { at, turns } of waiting.slice(-2)) talks.push(`${ago(at, now)} the learner said, among other things: ${turns.filter((t) => t.who === "learner").map((t) => t.text).join(" / ").slice(-400)}`);
  const ahead = memory.ahead.filter((x) => askable(x, now)).map((x) => `noted ${ago(x.at, now)}: ${x.text}`);
  if (!memory.facts.length && !talks.length && !ahead.length) return ["You have not met the learner before."];
  return [
    "You and the learner know each other. Talk like somebody who remembers, and bring up what you know only where it fits. Never make up anything you have lived through together.",
    ...(memory.facts.length ? [`What you know about them: ${memory.facts.join(" ")} Never ask for any of this again. Ask what lies behind it instead.`] : []),
    ...(talks.length ? [`Your last conversations:\n${talks.map((t) => `- ${t}`).join("\n")}\nDo not go through the same things again.`] : []),
    ...(ahead.length ? [`Still to come or unfinished in their life:\n${ahead.map((t) => `- ${t}`).join("\n")}`] : []),
  ];
}

const plain = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Adds a fact, unless it is known. Returns whether it was new. */
export function addFact(memory, text) {
  const fact = text.trim();
  if (!plain(fact) || memory.facts.some((x) => plain(x) === plain(fact))) return false;
  memory.facts = [...memory.facts, fact].slice(-MOST.facts);
  return true;
}

/** Takes over what a recap found. `known` are the facts as the model saw them, which it counts from 1. */
export function learn(memory, { memory: text, told, new_facts: found, outdated, ask_next: ahead }, { at, id, known }) {
  const wrong = outdated.map((n) => known[n - 1]);
  memory.facts = memory.facts.filter((x) => !wrong.includes(x));
  const added = found.filter((x) => addFact(memory, x));
  if (text.trim()) memory.talks = [...memory.talks, { at, id, memory: text.trim(), ...(told && { told }) }].sort((a, b) => a.at - b.at).slice(-MOST.talks);
  const old = new Set(memory.ahead.map((x) => plain(x.text)));
  memory.ahead = [...memory.ahead, ...ahead.filter((x) => plain(x) && !old.has(plain(x))).map((x) => ({ at, text: x.trim() }))].slice(-MOST.ahead);
  return added;
}

/** Forgets one thing: `kind` is "facts", "talks" or "ahead". */
export function forget(memory, kind, i) {
  const [gone] = memory[kind].splice(i, 1);
  memory.begun = memory.begun.filter((x) => x !== gone);
}

/** Puts a fact right. An empty text forgets it. */
export function change(memory, i, text) {
  const old = memory.facts[i];
  memory.begun = memory.begun.filter((x) => x !== old);
  if (text.trim()) memory.facts[i] = text.trim();
  else memory.facts.splice(i, 1);
}

/** Up to 0.25 each language had facts of its own, and conversations left only a summary for the learner. */
export function fromLanguages(languages) {
  const memory = emptyMemory();
  for (const [id, l] of Object.entries(languages)) {
    for (const fact of l.facts ?? []) addFact(memory, fact);
    const told = (l.sessions ?? []).filter((s) => s.kind === "talk" && s.summary && ["Just talk", "Tell what happened"].includes(s.title)).slice(-TOLD);
    memory.talks.push(...told.map((s) => ({ at: s.at, id, memory: s.summary.replace(/\byou(r?)\b/gi, (_, r, i) => `${i ? "the" : "The"} learner${r ? "'s" : ""}`) })));
  }
  memory.talks.sort((a, b) => a.at - b.at);
  return memory;
}
