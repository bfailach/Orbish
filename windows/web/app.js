import { LANGUAGES, LEVELS, NAME, SCENES } from "./languages.js";
import { COURSE, MOST_TOPICS, TOPICS, goalText, phrasesIn, roleText, topicName } from "./course.js";
import { advance, allLessons, answered, drop, earlierPhrases, findLesson, gradeTest, lessonState, misheard, newRun, newTest, nextLesson, opener, question, shown, startLevel, step, usable } from "./lessons.js";
import { makePlan, newClock, planText, tick, touch } from "./plan.js";
import { treeView } from "./tree.js";
import { ENOUGH, STORIES, STORY_LEVELS, inLanguage, nextStory, script, storiesFor, storyLevel, titleOf } from "./stories.js";
import * as store from "./store.js";
import { addFact, asItself, beginning, change, forget, hasBegun, learn } from "./memory.js";
import { TONGUES, capital, languageName, tongue, tr, useTongue } from "./texts.js";
import { MODELS, TutorError, check, checkTold, downloadHearing, downloadModel, downloadVoices, complicationNote, helpTelling, inventEncounter, judge, lastSpeed, partialField, partialReply, performance as modelPerformance, status, systemPrompt, translate, tutorTurn, warm, weighTold, writeExercises, writePhrases, writeRecap } from "./tutor.js";
import { amend, caught, compare, units } from "./compare.js";
import { addExercises, isOver, isPassed, newDrill, nextExercise, setVerdict } from "./drill.js";
import { whoReturns } from "./encounters.js";
import { matchAnswer } from "./microphone.js";
import * as voice from "./voice.js";
import { enliven, nudge, setLight } from "./glass.js";
import { colorLights, showLights } from "./lights.js";
import * as sounds from "./sounds.js";
import { readTones, tonesView } from "./tones.js";
import { flag } from "./flags.js";
import { halves, poster, titleView } from "./poster.js";
import { dress, mark, setStage, stage } from "./stage.js";
import { KINDS, accents, buy, earn, find, itemsOf, look, money, owns, portrait, rewardDay, stillTables, wear, whenEarned } from "./shop.js";

const app = document.getElementById("app");
const toastBox = document.getElementById("toast");
const $ = (selector) => app.querySelector(selector);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const MIC = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>`;

let view = "setup";
let picked = "surprise"; // the situation on offer
let pickedStory = null; // the story on offer, or null for the next one
let telling = null; // the story being heard or told
let welcome = { at: 0, level: null, again: false }; // the first questions
let chosen = null; // the lesson whose description is shown
let quiz = null; // the lesson or level test in progress
let reviewing = null; // { at, clock, count } since the first card
let setup = { state: "checking" };
let ownVoices = "unavailable"; // the tutors' own: "ready", "missing" or "unavailable"
let ownHearing = {}; // the recognizers on this PC, likewise for each language
let skipVoices = false;
let pace = null; // how long the last reply took: { words, sound, speed }
let engine = null; // where the model runs, as last reported
let encounter = null; // the encounter on offer: { busy, error, scene, abort, wish }
let drill = null; // the practice of a mistake in progress, from drill.js, with what the screen needs
let talk = null; // the conversation in progress
let recap = null; // { entry, busy, error, result } for the conversation just finished
let recovered = false; // Orbish was closed during a conversation, which has been kept
let trying = null; // the item of the shop that the orb shows, though it may not be owned
let review = null; // the card in hand: { card, verdict, turned }, with what the screen needs

let toastTimer;
function toast(message) {
  if (!message) return;
  toastBox.textContent = message;
  toastBox.className = "show";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toastBox.className = ""), 4500);
}

const earnedBox = document.getElementById("earned");
let earnedNow = 0; // what the box on screen adds up to
let earnedTimer;
whenEarned((amount) => {
  earnedNow += amount;
  earnedBox.textContent = `+${money(earnedNow)}`;
  earnedBox.className = "show";
  if ($("#sparks")) $("#sparks").textContent = store.state.sparks;
  clearTimeout(earnedTimer);
  earnedTimer = setTimeout(() => {
    earnedBox.className = "";
    earnedNow = 0;
  }, 2500);
});

/** Gives the app the language that was chosen for it. */
function speakTongue() {
  useTongue(store.state.tongue);
  document.documentElement.lang = tongue();
}

/** Gives the orb what was chosen in the shop, or what is being tried on there. */
function dressUp(trying) {
  const { light, face, wear: worn } = look(trying);
  setLight(light);
  colorLights(light);
  const { style } = document.documentElement;
  for (const [name, color] of Object.entries(accents(light))) color ? style.setProperty(name, color) : style.removeProperty(name);
  dress(worn);
  document.documentElement.dataset.around = worn.around ? worn.id : "";
  document.documentElement.style.setProperty("--pixels", face.color);
  stillTables(light).forEach((table, i) => document.querySelectorAll("#still [tableValues]")[i].setAttribute("tableValues", table));
  document.documentElement.style.setProperty("--still", light.price ? "url(#still)" : "none");
}

const current = () => LANGUAGES[store.state.current];
/** The name of the language being learned, in the language of the app and as it stands in a sentence. */
const language = () => languageName(store.state.current);

const request = (signal) => ({ id: store.state.current, model: store.state.model, signal });

/** Says without words that something went right, wrong, or that an aim is reached. */
function signal(kind) {
  nudge(kind);
  return store.state.sounds ? sounds.play(kind).catch((error) => console.warn("No sound:", error)) : undefined;
}

// Where the answer is known beforehand, so that the recognizer can be asked about it.
const EXERCISES = ["quiz", "practise", "review"];

function go(next) {
  view = next;
  render();
  if (EXERCISES.includes(next) || next === "talk" || next === "story") voice.prepareListening(store.state.current, EXERCISES.includes(next));
}

// ---- Screens ---------------------------------------------------------------

const amount = (done, total) => (total && done === total ? tr`Unpacking, which can take two minutes` : total ? total < 1e9 ? tr`${Math.round(done / 1e6)} of ${Math.round(total / 1e6)} MB` : tr`${(done / 1e9).toFixed(1)} of ${(total / 1e9).toFixed(1)} GB` : tr`Connecting`);
const VOICES_SIZE = "0.5 GB";
const HEARING_SIZE = { it: "490 MB", fr: "490 MB", zh: "160 MB" };
const hearingAlso = () => ({ it: tr`It also understands French.`, fr: tr`It also understands Italian.`, zh: "" })[store.state.current];

function setupScreen() {
  const m = MODELS[store.state.model];
  const { state, done, total, error } = setup;
  const [title, below] = {
    checking: [tr`Getting ready`, `<p class="soft">${tr`Looking for the language model.`}</p>`],
    stopped: [tr`Getting ready`, `<p class="soft">${tr`Waking Ollama, the program that runs the language model.`}</p>`],
    missing: [tr`One program to install`, `<p>${tr`Orbish thinks with a free language model that runs on this PC, inside a program called Ollama. No account or key is needed.`}</p>
      <p><a href="https://ollama.com/download/windows" target="_blank" rel="noopener">${tr`Download Ollama for Windows`}</a><br>${tr`Install it, then come back here.`}</p>
      <button class="primary" data-do="checkSetup">${tr`I have installed it`}</button>`],
    "no-model": [tr`Download the language model`, `<p>${tr`${m.name}, about ${m.size}. This happens once.`}</p>
      <button class="primary" data-do="download">${tr`Download ${m.name}`}</button>`],
    "no-voices": [tr`Download ${NAME}'s voices`, `<p>${tr`${NAME} speaks with voices that run on this PC, about ${VOICES_SIZE}. This happens once, and nothing needs to be installed in Windows.`}</p>
      <div class="row"><button class="primary" data-do="downloadVoices">${tr`Download the voices`}</button>
      <button class="quiet" data-do="skipVoices">${tr`Use the voices in Windows for now`}</button></div>`],
    "no-hearing": [tr`Download ${language()} listening`, `<p>${tr`${current().tutor} understands you with a recognizer that runs on this PC, about ${HEARING_SIZE[store.state.current]}. This happens once.`} ${hearingAlso()}</p>
      <div class="row"><button class="primary" data-do="downloadHearing">${tr`Download ${language()} listening`}</button>
      <button class="quiet" data-do="checkSetup">${tr`Type my answers for now`}</button></div>`],
    downloading: [tr`Download under way`, `<progress id="progress" max="100" value="${total ? (done / total) * 100 : 0}"></progress><p class="soft" id="amount">${amount(done, total)}</p><p>${tr`Keep this window open. If it stops, start it again.`}</p>`],
  }[state];
  const waits = ["missing", "no-model", "no-voices", "no-hearing"].includes(state);
  return `${header()}${poster(title, stage(waits ? "idle" : "thinking"), `${error ? `<p class="problem">${esc(error)}</p>` : ""}${below}`)}`;
}

const header = (left = "", right = "") => `<header class="bar"><div class="left">${left}</div><b class="logo">orbish</b><div class="right">${right}</div></header>`;

const languageBar = () => `<div class="languages">${Object.keys(LANGUAGES).map((id) =>
  `<button data-do="language" data-arg="${id}" aria-pressed="${id === store.state.current}">${flag(id)}${capital(languageName(id))}</button>`).join("")}</div>`;

/** What the entry Learn holds, as a second row of tabs. */
const PARTS = { lessons: "Lessons", situations: "Situations", stories: "Stories" };

/** The top of the main screens. `left` replaces the languages where they cannot be changed. */
const nav = (left = languageBar()) => {
  const due = store.dueCards(store.lang()).length;
  const tab = (id, label, on = view === id) => `<button data-do="go" data-arg="${id}" ${on ? 'aria-current="page"' : ""}>${tr(label)}</button>`;
  const learning = Object.hasOwn(PARTS, view);
  return header(left, `<nav class="tabs" aria-label="${tr`Main`}">${tab("home", "Talk")}${tab("lessons", "Learn", learning)}${tab("review", `${tr`Review`}${due ? ` (${due})` : ""}`)}${tab("progress", "Progress")}${tab("settings", "Settings")}</nav>`)
    + (learning ? `<nav class="parts" aria-label="${tr`Learn`}">${Object.entries(PARTS).map(([id, label]) => tab(id, label)).join("")}</nav>` : "");
};

/** The top while something is under way: what it is at the left, and the way out at the right. */
const under = (name, buttons) => header(`<span class="where">${flag(store.state.current)}${name}</span>`, buttons);
const leave = (to = "home") => `<button data-do="go" data-arg="${to}">${tr`Leave`}</button>`;

/** The keys at the bottom: help at the left, the microphone in the middle, and the way on at the right. */
const keys = (left, middle, right) => `<div class="keys"><div class="left">${left}</div>${middle || "<span></span>"}<div class="right">${right}</div></div>`;

const micKey = (what, on, off = false) => (canListen() ? `<button class="mic ${on ? "on" : ""}" data-do="${what}" aria-label="${on ? tr`Finish speaking` : tr`Speak`}" title="${tr`Space`}" ${off ? "disabled" : ""}>${MIC}</button>` : "");

/** A card or an exercise: what it says, and below it the keys. */
const task = (text, controls) => `<div class="text">${text}</div><div class="controls">${controls}</div>`;

const isSlow = () => engine?.loaded && engine.layers && engine.layers[0] < engine.layers[1];
const slowAdvice = () => tr`Close games and other programs that use the card, update the AMD driver and Ollama, then restart the PC. If that changes nothing, choose the smaller language model.`;

function performanceText() {
  if (!engine) return tr`Checking where the language model runs.`;
  if (!engine.loaded) return tr`The language model is not loaded. It loads when a conversation starts.`;
  if (!engine.layers) return tr`The language model is loaded, but Ollama's log does not say where it runs.`;
  return isSlow() ? `${tr`Only ${engine.layers[0]} of the language model's ${engine.layers[1]} layers run on the graphics card. The rest run on the processor, which is slow.`} ${slowAdvice()}` : tr`The language model runs entirely on the graphics card.`;
}

const paceText = () => (!pace?.sound ? "" : pace.speed ? tr`Last reply: first words after ${pace.words.toFixed(1)} s, voice after ${pace.sound.toFixed(1)} s, ${Math.round(pace.speed)} tokens a second.` : tr`Last reply: first words after ${pace.words.toFixed(1)} s, voice after ${pace.sound.toFixed(1)} s.`);

/** Looks up where the model runs, and shows it if the current screen does. */
async function checkEngine() {
  try {
    engine = await modelPerformance(store.state.model);
  } catch (error) {
    return console.warn("No performance figures:", error);
  }
  if (view === "home") return render();
  const box = view === "settings" && $("#engine");
  if (box) box.textContent = performanceText();
}

const levelOptions = (chosen) => Object.entries(LEVELS).map(([id, label]) =>
  `<option value="${id}" ${id === chosen ? "selected" : ""}>${id} · ${tr(label)}</option>`).join("");

const canListen = () => voice.canListen(store.state.current);
const lacksHearing = () => ownHearing[store.state.current] === "missing";

const ARROWS = { back: "M20 12H4M10 6l-6 6 6 6", on: "M4 12h16M14 6l6 6-6 6" };
const PLAY = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z"/></svg>`;
const PAUSE = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4.5" height="14" rx="1.2"/><rect x="13.5" y="5" width="4.5" height="14" rx="1.2"/></svg>`;
const arrow = (way, label) => `<button class="arrow" data-do="step" data-arg="${way === "on" ? 1 : -1}" aria-label="${label}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="${ARROWS[way]}"/></svg></button>`;

/** The situations, one at a time. `start` is the action that begins it. */
function offers() {
  const scenes = SCENES.slice(1);
  return [
    { id: "surprise", title: tr`Random encounter`, about: tr`Something unexpected happens to you, and you have to talk your way through it.`, start: "surprise", face: "surprised" },
    { id: "listening", title: tr`Listening practice`, about: tr`${current().tutor}'s words stay hidden until you have answered them or written them down.`, start: "listening", face: "curious" },
    ...scenes.map(({ id, title, short, goal }) => ({ id, title: tr(title), short: short && tr(short), about: tr(goal), start: "talk", face: "happy" })),
  ];
}

const offer = ({ id, about, start }) => `<p id="about">${about}</p>
  <div class="start">${arrow("back", tr`Previous situation`)}<button class="primary" id="start" data-do="${start}" data-arg="${id}">${MIC}<span>${tr`Start`}</span></button>${arrow("on", tr`Next situation`)}</div>`;

const homeNotices = () => {
  return `<div class="notices">${isSlow() ? `<p class="problem notice">${tr`Replies will be slow, because only ${engine.layers[0]} of the language model's ${engine.layers[1]} layers run on the graphics card.`} <button data-do="go" data-arg="settings">${tr`What to do`}</button></p>` : ""}${lacksHearing() ? `<p class="notice">${tr`Orbish cannot hear ${language()} yet, so you answer by typing.`} <button data-do="downloadHearing">${tr`Download listening for this PC, ${HEARING_SIZE[store.state.current]}`}</button></p>` : ""}</div>`;
};

/** Today's plan, made anew each day. What is ticked off stays until then. */
function todaysPlan(p = store.lang()) {
  const { topics, minutes } = store.state;
  if (p.plan?.day !== store.localDay()) {
    p.plan = makePlan(p, minutes, topics);
    store.save();
  }
  return p.plan;
}

/** Plans the rest of the day again, after a change of what the plan depends on. */
function planAgain() {
  for (const p of Object.values(store.state.languages)) p.plan = null;
  const p = store.lang();
  p.plan = makePlan(p, Math.max(5, store.state.minutes - store.minutesToday()), store.state.topics);
}

function planList() {
  const { items } = todaysPlan();
  return `<ol class="plan">${items.map((item, i) => `<li class="${item.done ? "done" : ""}"><button data-do="planned" data-arg="${i}" ${item.done ? "disabled" : ""}><i></i><span>${esc(planText(item, store.state.topics))}${item.done ? `<span class="unseen">${tr`, done`}</span>` : ""}</span><small>${tr`${item.minutes} min`}</small></button></li>`).join("")}</ol>`;
}

const strong = (n) => `<b>${n}</b>`;

function today() {
  const goal = store.state.minutes;
  const spent = store.minutesToday();
  const days = store.streak();
  return `<div class="today"><p>${strong(spent)} ${tr`of ${goal} minutes today`}</p><progress max="${goal}" value="${Math.min(spent, goal)}" aria-label="${tr`Minutes today`}"></progress>
    <p>${strong(days)} ${days === 1 ? tr`day in a row` : tr`days in a row`}</p>
    <p><b id="sparks">${store.state.sparks}</b> ${store.state.sparks === 1 ? tr`spark` : tr`sparks`} <button class="link" data-do="go" data-arg="shop">${tr`Shop`}</button></p></div>`;
}

/** Orby, ready to talk. */
function home() {
  const p = store.lang();
  if (!store.state.welcomed || !p.level) return welcomeScreen();
  return `${nav()}${homeNotices()}
    ${poster(current().talk, stage("idle", "happy"), `<div class="offer home">
      <div class="due"><p class="tag">${tr`Your plan for today`}</p>${planList()}
        ${p.unwritten.length ? `<button class="link" data-do="finishRecap">${p.unwritten.length === 1 ? tr`Write the recap of your last conversation` : tr`Write a recap, ${p.unwritten.length} are waiting`}</button>` : ""}</div>
      <div id="offer"><button class="primary" id="start" data-do="talk" data-arg="free">${MIC}<span>${tr`Start`}</span></button>
        <label class="level">${tr`${NAME} speaks at level`}<select id="level" data-change="level">${levelOptions(p.level)}</select></label></div>
      <div class="focus">${today()}</div></div>`, current().speech)}`;
}

function situationsScreen() {
  const all = offers();
  const pick = all.find((o) => o.id === picked);
  return `${nav()}${homeNotices()}
    ${poster(pick.title, stage("idle", pick.face), `<div class="offer"><div class="due"></div><div id="offer">${offer(pick)}</div><div class="focus"></div></div>
      <div class="picks">${all.map((o) => `<button data-do="pick" data-arg="${o.id}" aria-pressed="${o === pick}">${o.short ?? o.title}</button>`).join("")}</div>`)}`;
}

/** The stories of one level, one at a time. */
function storiesScreen() {
  const all = storiesOnOffer();
  const story = storyOnOffer();
  return `${nav()}${homeNotices()}
    ${poster(titleOf(story, store.state.current), stage("idle", "curious"), `<div class="offer"><div class="due"><label class="level">${tr`Level`}<select id="storyLevel" data-change="storyLevel">${STORY_LEVELS.map((id) => `<option value="${id}" ${id === story.level ? "selected" : ""}>${id} · ${tr(LEVELS[id])}</option>`).join("")}</select></label></div>
      <div id="offer">${storyOffer(story)}</div><div class="focus"><p class="soft">${tr`${all.filter((x) => store.lang().stories[x.id]?.told).length} of ${all.length} told at this level`}</p></div></div>
      <div class="picks">${all.map((x) => `<button data-do="pick" data-arg="${x.id}" aria-pressed="${x === story}">${tr(TOPICS[x.topic])}</button>`).join("")}</div>`)}`;
}

const storiesOnOffer = () => storiesFor(storyLevel(store.lang()), store.state.topics);

function storyOnOffer() {
  const all = storiesOnOffer();
  return all.find((x) => x.id === pickedStory) ?? nextStory(store.lang(), all);
}

function storyOffer(story) {
  const { title } = inLanguage(story, store.state.current);
  const told = store.lang().stories[story.id]?.told;
  return `<p id="about"><b lang="${current().speech}">${esc(title)}</b><br>${told ? tr`You told it on ${store.localDay(told)}.` : tr`Listen, read along, then tell it yourself. About 8 minutes.`}</p>
    <div class="start">${arrow("back", tr`Previous story`)}<button class="primary" id="start" data-do="story" data-arg="${story.id}">${PLAY}<span>${tr`Listen`}</span></button>${arrow("on", tr`Next story`)}</div>`;
}

/** Colours and things to wear. Whatever is chosen is shown on the orb at once, and paid for only with Buy. */
function shopScreen() {
  return `${nav()}<div class="shop"><div class="head"><h1>${tr`Shop`}</h1><p><b id="sparks">${store.state.sparks}</b> ${tr`sparks to spend. Only learning earns them.`}</p></div>${stage("idle", "happy")}<div class="goods">
    ${Object.entries(KINDS).map(([kind, title]) => `<div class="stack"><h2>${tr(title)}</h2><div class="items ${kind}" role="group" aria-label="${tr(title)}">${itemsOf(kind).map(good).join("")}</div></div>`).join("")}
    <div class="till" id="till">${till()}</div></div></div>`;
}

function good(item) {
  const on = look(trying)[item.kind] === item;
  const swatch = item.color ?? (item.colors && `linear-gradient(${item.colors.slice(0, 5).join(",")})`);
  return `<button data-do="tryOn" data-arg="${item.id}" aria-pressed="${on}">${item.kind === "wear" ? portrait(item, look(trying)) : `<i style="background:${swatch}"></i>`}<span>${tr(item.name)}</span><small>${look()[item.kind] === item ? tr`On` : owns(item) ? tr`Yours` : item.price}</small></button>`;
}

function till() {
  if (!trying || owns(trying)) return `<p class="soft">${tr`Choose something to see it on ${NAME}.`}</p>`;
  const missing = trying.price - store.state.sparks;
  return `<button class="primary" data-do="buy" ${missing > 0 ? "disabled" : ""}>${tr`Buy ${tr(trying.name)} for ${money(trying.price)}`}</button>${missing > 0 ? `<p class="soft">${tr`${money(missing)} more to go.`}</p>` : ""}`;
}

// ---- Welcome -----------------------------------------------------------------

const MINUTES = [5, 10, 15, 20, 30, 45];
const WELCOME = ["language", "topics", "minutes", "level"];

const tongueChoice = () => `<label class="why">${tr`Language of the app`}<select id="tongue" data-change="tongue">${Object.entries(TONGUES).map(([id, name]) => `<option value="${id}" lang="${id}" ${id === tongue() ? "selected" : ""}>${name}</option>`).join("")}</select></label>`;

const choices = (name, all, chosen) => `<div class="choices" role="group">${all.map(([id, label]) => `<button data-do="${name}" data-arg="${id}" aria-pressed="${chosen.includes(id)}">${label}</button>`).join("")}</div>`;

/** The first questions, one at a time. Another language only needs its level. */
function welcomeScreen() {
  const s = store.state;
  const p = store.lang();
  const at = s.welcomed && !welcome.again ? "level" : WELCOME[welcome.at];
  const [title, face, below] = {
    language: [tr`Hi, I'm ${NAME}`, "happy", `<p>${tr`I will practise with you, aloud, every day. Which language first?`}</p>${languageBar()}
      <label class="why">${tr`Why are you learning it? (optional)`}<input id="goal" data-change="goal" maxlength="200" autocomplete="off" value="${esc(p.goal)}"></label>
      ${tongueChoice()}`],
    topics: [tr`What do you like?`, "curious", `<p>${tr`Choose up to ${MOST_TOPICS}. They become lessons of their own, and something to talk about.`}</p>${choices("topic", Object.entries(TOPICS).map(([id, name]) => [id, tr(name)]), s.topics)}`],
    minutes: [tr`How long each day?`, "calm", `<p>${tr`A little every day works better than much at once. You can change it at any time.`}</p>${choices("minutes", MINUTES.map((m) => [String(m), tr`${m} minutes`]), [String(s.minutes)])}`],
    level: [tr`Your ${language()} level?`, "curious", `<p>${tr`The lessons below your level will be open from the start. If you are not sure, take the test: about five minutes, aloud.`}</p>${choices("startAt", Object.entries(LEVELS).map(([id, label]) => [id, `<b>${id}</b> ${tr(label)}`]), [welcome.level ?? p.lessonLevel ?? p.level])}`],
  }[at];
  const last = at === "level";
  const ready = !last || (welcome.level ?? p.lessonLevel ?? p.level);
  return `${s.welcomed ? nav() : header()}<div class="card-page">${stage("idle", face)}<div class="body welcome">
    <h1>${title}</h1>${below}
    <div class="row">${at !== "language" && !(s.welcomed && !welcome.again) ? `<button class="quiet" data-do="welcomeBack">${tr`Back`}</button>` : ""}
      ${last ? `<button class="quiet" data-do="levelTest">${tr`Take the test`}</button>` : ""}
      <button class="primary" data-do="welcomeOn" ${ready ? "" : "disabled"}>${last ? tr`Start` : tr`Next`}</button></div></div></div>`;
}

// ---- Lessons -----------------------------------------------------------------

function lessonsScreen() {
  const p = store.lang();
  chosen ??= nextLesson(p, store.state.topics)?.id ?? COURSE[0].id;
  if (!allLessons(store.state.topics).some((l) => l.id === chosen)) chosen = COURSE[0].id;
  return `${nav()}<div class="lessons"><h1 class="unseen">${tr`Lessons`}</h1><div class="field" id="map" tabindex="-1">${treeView(p, store.state.topics, chosen)}</div><aside id="lesson" class="pane">${lessonPanel()}</aside></div>`;
}

function lessonPanel() {
  const p = store.lang();
  const lesson = findLesson(chosen, store.state.topics);
  const state = lessonState(p, lesson);
  const kept = p.lessons[lesson.id];
  const place = lesson.topic ? tr`your topic` : tr`lesson ${COURSE.filter((l) => l.level === lesson.level).findIndex((l) => l.id === lesson.id) + 1}`;
  return `<div class="stack"><p class="tag">${lesson.level}, ${place}</p><h2>${esc(tr(lesson.title))}</h2><p>${esc(goalText(lesson))}</p>
    ${state === "locked" ? `<p class="soft">${tr`Finish ${esc(tr(opener(lesson).title))} to unlock it.`}</p>` : kept?.learned
      ? `<button class="primary" data-do="useLesson" data-arg="${lesson.id}">${state === "done" ? tr`Do the situation again` : tr`Use the phrases now`}</button><button class="quiet" data-do="lesson" data-arg="${lesson.id}">${tr`Learn the phrases again`}</button>`
      : `<button class="primary" data-do="lesson" data-arg="${lesson.id}">${tr`Start, about 10 minutes`}</button>`}
    ${state === "done" ? `<p class="soft">${tr`Finished on ${store.localDay(kept.done)}.`}</p>` : ""}</div>
    <div class="stack foot"><label>${tr`Your lessons start at`}<select id="lessonLevel" data-change="lessonLevel">${levelOptions(startLevel(p))}</select></label><button class="link" data-do="levelTest">${tr`Take the level test`}</button></div>`;
}

function quizScreen() {
  return `${under(quiz.kind === "test" ? tr`${capital(language())} level test` : esc(tr(quiz.lesson.title)), leave(quiz.from))}<div class="card-page">${stage(quiz.mood, quiz.face)}<div class="body" id="quiz">${quiz.kind === "test" ? testing() : learning()}</div></div>`;
}

function testing() {
  const { test } = quiz;
  if (test.result) return `<h1>${test.result}</h1><p>${tr(LEVELS[test.result])}. ${test.result === COURSE[0].level ? tr`You begin with the first lesson.` : tr`The lessons below it will be open.`} ${tr`This rests on ${test.asked} short sentences, so choose another level if it feels wrong.`}</p>
    ${choices("startAt", Object.keys(LEVELS).map((id) => [id, id]), [welcome.level ?? test.result])}
    <div class="row"><button class="primary" id="next" data-do="acceptLevel">${tr`Start at ${welcome.level ?? test.result}`}</button></div>`;
  return task(`<div class="stack"><p class="tag">${tr`Say in ${language()}. Sentence ${test.asked + 1}`}</p><h1 class="ask">${esc(question(test).english)}</h1></div>`,
    answering(quiz, "sayQuiz", "quiz", skip("pass", tr`I don't know`, quiz)));
}

function learning() {
  const { run, lesson, error, mood } = quiz;
  const { speech } = current();
  if (!run) return error
    ? `<h1>${tr`No lesson yet`}</h1><p class="problem">${esc(error)}</p><button class="primary" data-do="lesson" data-arg="${lesson.id}">${tr`Try again`}</button>`
    : `<h1>${tr`Writing your lesson`}</h1><p class="soft">${lesson.topic ? tr`Phrases about ${topicName(lesson.topic)}.` : ""}</p>`;
  const now = step(run);
  if (!now) return `<p class="tag">${tr`${run.first} of ${run.asked} recalled at the first try`}</p><h1>${tr`Now use them`}</h1><p>${esc(goalText(lesson))}</p><p class="soft">${tr`${NAME} plays ${esc(roleText(lesson))}.`}</p>
    <div class="row"><button class="quiet" data-do="go" data-arg="lessons">${tr`Later`}</button><button class="primary" id="next" data-do="useLesson" data-arg="${lesson.id}">${MIC}${tr`Start`}</button></div>`;
  const { phrase, kind } = now;
  if (kind === "learn") {
    const fresh = run.queue.filter((x) => x.kind === "learn").length;
    const on = mood === "listening";
    return task(`<p class="tag">${tr`New phrase ${run.at + 1} of ${fresh}. Listen, then say it.`}</p>
      <div class="stack"><p class="ask" lang="${speech}">${quiz.units ? marked(quiz.units, store.state.current === "zh") : esc(phrase.answer)}</p>${phrase.pinyin ? `<p class="pinyin">${esc(phrase.pinyin)}</p>` : ""}<p class="soft">${esc(phrase.english)}</p></div>
      <div class="links">${reportButton()}</div>`, `<p class="live" id="live">${esc(on ? quiz.partial || tr`Listening` : quiz.units ? (quiz.units.every((u) => u.heard) ? tr`Every word was understood.` : tr`Underlined parts were not recognized.`) : "")}</p>
      ${keys(`<button data-do="hearPhrase">${tr`Hear it`}</button>${hearAnswer(quiz)}`, micKey("sayQuiz", on), onward("quizOn"))}`);
  }
  const left = run.queue.length - run.at;
  const asked = `<p class="soft">${tr`From memory, ${left} to go`}</p>
    <div class="stack"><p class="tag">${tr`Say in ${language()}`}</p><h1 class="ask">${esc(phrase.english)}</h1></div>`;
  if (!run.verdict) return task(`${asked}${run.hint ? `<div class="fix"><p class="better" lang="${speech}">${blur(run.hint.said, run.hint.better)}</p><p class="soft">${tryAgain(run.hint)}</p></div>` : ""}`,
    answering(quiz, "sayQuiz", "quiz", skip("pass", tr`Show me`, quiz)));
  return task(`${asked}<div class="fix">${run.verdict.right ? `<p class="tag">${tr`Right`}</p>` : ""}<p class="better ask" lang="${speech}">${run.verdict.right || !quiz.said ? esc(run.verdict.better) : amended(quiz.said, run.verdict.better)}</p>
        ${run.verdict.pinyin ? `<p class="pinyin">${esc(run.verdict.pinyin)}</p>` : ""}${run.verdict.why ? `<p>${esc(run.verdict.why)}</p>` : ""}${run.verdict.right ? "" : `<p class="soft">${tr`It comes back at the end.`}</p>`}</div>
      <div class="links">${!run.verdict.right && quiz.said && quiz.recording ? `<button data-do="misheardQuiz">${tr`I said it right, ${NAME} misheard`}</button>` : ""}${reportButton()}</div>`,
    keys(`<button data-do="hearPhrase">${tr`Hear it`}</button>${hearAnswer(quiz)}`, "", onward("quizOn")));
}

/** Moves on. The key Enter finds it by its id. */
const onward = (what) => `<button class="primary" id="next" data-do="${what}">${tr`Next`}</button>`;

/** Gives an answer up. */
const skip = (what, label, d) => `<button data-do="${what}" ${d.mood === "thinking" ? "disabled" : ""}>${label}</button>`;

const reportButton = () => `<button data-do="reportPhrase">${tr`Report this phrase`}</button>`;

/** Points to the mistake without giving the answer away. */
const tryAgain = ({ said, better }) => {
  const off = mark(said, compare(said, better, store.state.current)).some((piece) => piece.off);
  return off ? "Not yet. Put the marked words right." : "Not yet. Something is missing.";
};

/** Brings a name in the row of situations into view. Moves the row only, never the page. */
function showPick(button) {
  const row = button?.parentElement;
  if (row) row.scrollLeft += button.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - button.offsetWidth) / 2;
}

/** What the arrows and the row of names go through on this screen: its ids, the one on offer, and how to show one. */
const offered = () => (view === "stories"
  ? { ids: storiesOnOffer().map((x) => x.id), on: storyOnOffer().id, take: (id) => (pickedStory = id), show: () => ({ title: titleOf(storyOnOffer(), store.state.current), html: storyOffer(storyOnOffer()), face: "curious" }) }
  : { ids: offers().map((x) => x.id), on: picked, take: (id) => (picked = id), show: () => {
    const o = offers().find((x) => x.id === picked);
    return { title: o.title, html: offer(o), face: o.face };
  } });

/** Changes what is on offer without drawing the screen anew, so that the orb stays in motion. */
function pick(id) {
  const { on, take, show } = offered();
  if (on === id) return;
  const focused = document.activeElement?.closest("#offer [data-do]")?.dataset;
  take(id);
  const { title, html, face } = show();
  $("#title").innerHTML = titleView(halves(title));
  $("#title").className = "entering";
  $("#offer").innerHTML = html;
  if (focused) $(`#offer [data-do="${focused.do}"]${focused.do === "step" ? `[data-arg="${focused.arg}"]` : ""}`)?.focus();
  for (const button of app.querySelectorAll(".picks button")) {
    button.setAttribute("aria-pressed", button.dataset.arg === id);
    if (button.dataset.arg === id) showPick(button);
  }
  setStage($("#stage"), "idle", face);
}

function stepOffer(way) {
  const { ids, on } = offered();
  pick(ids[(ids.indexOf(on) + Number(way) + ids.length) % ids.length]);
}

function encounterScreen() {
  const { busy, error, scene } = encounter;
  if (busy) return `${under(tr`Random encounter`, leave("situations"))}${poster(tr`Making up an encounter`, stage("thinking"), `<p class="soft">${tr`Somewhere in ${tr(current().place)}.`}</p>`)}`;
  if (error) return `${under(tr`Random encounter`, leave("situations"))}${poster(tr`No encounter yet`, stage("idle", "broken"), `<p class="problem">${esc(error)}</p><button class="primary" data-do="another">${tr`Try again`}</button>`)}`;
  const last = scene.person.met.at(-1);
  return `${under(tr`Random encounter`, leave("situations"))}${poster(scene.title, stage("idle", "curious"), `<div class="offer">
    <div class="due"><p><span class="tag">${last ? tr`You meet ${esc(scene.person.name)} again` : tr`Random encounter`}</span>${esc(scene.situation)}</p></div>
    <div class="start"><button class="primary" data-do="meet">${MIC}${tr`Start`}</button><button class="quiet" data-do="another">${tr`Another one`}</button></div>
    <div class="focus"><p><span class="tag">${tr`Your aim`}</span>${esc(scene.goal)}</p>${last ? `<p><span class="tag">${tr`Last time`}</span>${esc(toYou(last))}</p>` : ""}</div></div>`)}`;
}

function talkScreen() {
  return `<div class="talk" data-words="${amountOfWords()}" id="talk">
    ${under(esc(tr(talk.scene.title)), `<button data-do="history" id="history">${historyLabel()}</button><button data-do="hide" id="hide">${hideLabel()}</button><button data-do="translations">${translationsLabel()}</button><button data-do="leave">${tr`End`}</button>`)}
    <div class="scene"><div class="aim" id="aim">${aim()}</div>${stage(talk.mood, talk.face)}<div class="hint" id="hint">${hint()}</div></div>
    <div class="lines" id="lines">${lines()}</div>
    <div class="controls" id="controls">${controls()}</div></div>`;
}

const historyLabel = () => (talk.history ? tr`Latest lines` : tr`Earlier lines`);
const hideLabel = () => (textIsHidden() ? tr`Show text` : tr`Hide text`);
const translationsLabel = () => (store.state.translations ? tr`Hide English` : tr`Show English`);

/** Where the present exchange begins: with the last answer, or with the question that is being answered. */
function present() {
  const mine = talk.lines.findLastIndex((x) => x.who === "me");
  return mine === talk.lines.length - 1 ? Math.max(0, mine - 1) : Math.max(0, mine);
}

/** Like subtitles: only the present exchange, unless the earlier lines are asked for. */
function lines() {
  const from = present();
  return talk.lines.map((item, i) => (i < from ? `<div class="past" ${talk.history ? "" : "hidden"}>${line(item, i)}</div>` : line(item, i))).join("");
}

/** How much of the screen the words need beside the orb. */
function amountOfWords() {
  const shown = talk.lines.slice(present());
  if (talk.history || shown.some((x) => x.tones || x.reading || x.dictation || x.repeat || x.fix?.result)) return "most";
  return shown.some((x) => x.fix) ? "more" : "some";
}

function hint() {
  const { showHint, lines: all } = talk;
  const help = showHint && all.at(-1)?.hint;
  return help ? `<p><span class="tag">${tr`You could say`}</span><b lang="${current().speech}">${esc(help.text)}</b></p>${help.pinyin ? `<p class="pinyin">${esc(help.pinyin)}</p>` : ""}<p class="soft">${esc(help.meaning)}</p>` : "";
}

/** What to achieve. Conversations with the tutors themselves have no aim. */
function aim() {
  const { id, goal, shownGoal = tr(goal), newGoal } = talk.scene;
  if (id === "free" || id === "story") return "";
  return talk.complicatedAt ? `<p><span class="tag">${tr`Complication`}</span>${esc(newGoal)}</p>` : `<p><span class="tag">${tr`Your aim`}</span>${esc(shownGoal)}</p>`;
}

/** Memories are kept in the third person, for the model. On screen they speak to the learner. */
const toYou = ({ memory, told }) => told || memory.replace(/\bthe tutor\b/gi, NAME).replace(/\b(t)he learner('s)?\b/gi, (_, t, of) => (t === "T" ? "You" : "you") + (of ? "r" : ""));

const isHidden = (item) => talk.hide && !item.shown;

/** Whether a line of the tutor on screen is hidden. Without one, whether the next will be. */
function textIsHidden() {
  const said = talk.lines.slice(talk.history ? 0 : present()).filter((x) => x.who === "tutor");
  return said.length ? said.some(isHidden) : talk.hide;
}

/** Stands in for a text that is still to be heard. It has the shape of the words, not the words. */
const unread = (text) => text.replace(/\p{Script=Han}/gu, "口").replace(/(?!口)[\p{L}\p{N}]/gu, "o");

function hiddenLine(item, index) {
  return `<div class="tutor ${item.ready ? "ready" : ""}"><p class="say unread" aria-label="${tr`Hidden until you answer`}">${unread(item.text)}</p>
    ${item.ready ? `${item === talk.lines.at(-1) ? `<form class="type heard" data-submit="heard"><input id="heard" name="heard" aria-label="${tr`Write what you heard`}" placeholder="${store.state.current === "zh" ? tr`What you heard, in pinyin or characters` : tr`Write what you heard`}" autocomplete="off" spellcheck="false"><button class="quiet">${tr`Check`}</button></form>` : ""}
    <div class="links"><button data-do="reveal" data-arg="${index}">${tr`Show the text`}</button></div>` : ""}</div>`;
}

const marked = (units, chinese) => units.map((u) => `<span class="unit ${u.heard ? "" : "missed"}">${esc(u.text)}</span>`).join(chinese ? "" : " ");

/** What the learner wrote down of a line, beside what it was. */
function dictation({ written, units, inPinyin }) {
  return `<div class="dictation"><p class="tag">${tr`You wrote`}</p><p>${esc(written)}</p>
    <p class="${inPinyin ? "pinyin" : ""}">${marked(units, store.state.current === "zh" && !inPinyin)}</p>
    <p class="small soft">${units.every((u) => u.heard) ? tr`You caught every word.` : tr`Underlined parts are the ones you missed.`}</p></div>`;
}

function line(item, index) {
  const speech = current().speech;
  if (item.who === "me") {
    return `<p class="mine" lang="${speech}">${esc(item.text)}</p>${item.fix ? correction(item, index) : ownTones(item, index)}`;
  }
  if (isHidden(item)) return hiddenLine(item, index);
  return `<div class="tutor ${item.ready ? "ready" : ""}"><p class="say ${item.text.length > (store.state.current === "zh" ? 32 : 80) ? "long" : ""}" lang="${speech}">${esc(item.text)}</p>
    ${item.pinyin ? `<p class="pinyin">${esc(item.pinyin)}</p>` : ""}
    ${store.state.translations && item.translation ? `<p class="soft">${esc(item.translation)}</p>` : ""}
    ${item.dictation ? dictation(item.dictation) : ""}
    ${item.repeat ? repeated(item.repeat, index) : ""}
    ${item.ready && index < present() ? `<div class="links">${again(index)}</div>` : ""}</div>`;
}

const again = (index, off = "") => `<button data-do="replay" data-arg="${index}" ${off}>${tr`Play again`}</button><button data-do="slow" data-arg="${index}" ${off}>${tr`Slower`}</button>${canListen() ? `<button data-do="repeat" data-arg="${index}" ${off || (isHidden(talk.lines[index] ?? {}) ? "disabled" : "")}>${tr`Say it`}</button>` : ""}`;

/** How the learner said a sentence of the tutor's, or a corrected one. */
const repeated = ({ units, recording }, index) => `<div class="stack repeat"><p lang="${current().speech}">${marked(units, store.state.current === "zh")}</p>
  <div class="links"><span class="small soft">${units.every((u) => u.heard) ? tr`Every word was understood.` : tr`Underlined parts were not recognized.`}</span>${recording ? `<button data-do="hearTry" data-arg="${index}">${tr`Hear me`}</button>` : ""}</div></div>`;

const readingNote = () => `<p class="small soft">${tr`Reading the tones`}</p>`;

/** Offers to compare the tones of a sentence that needed no correction, or shows them. */
const ownTones = ({ recording, reading, tones }, index) =>
  `${reading ? readingNote() : tones ? tonesView(tones, current().tutor) : ""}${recording ? `<div class="links">${hearMe(index)}${store.state.current === "zh" && !reading && !tones ? `<button data-do="tones" data-arg="${index}">${tr`Compare my tones`}</button>` : ""}</div>` : ""}`;

const hearAnswer = ({ recording }) => (recording ? `<button data-do="hearMyAnswer">${tr`Hear me`}</button>` : "");
const hearMe = (index) => `<button data-do="hearMe" data-arg="${index}">${tr`Hear me`}</button>`;

/** What was said, with the words that the correction does not keep out of focus. */
const blur = (said, better) => mark(said, compare(said, better, store.state.current)).map(({ text, off }) => (off ? `<span class="off">${esc(text)}</span>` : esc(text))).join("");

const TAGS = { out: "del", in: "ins" };

/** The correction in one line, with the learner's mistake struck out where it was made. */
function amended(said, better) {
  const pieces = amend(said, better, store.state.current);
  if (!pieces) return `<del>${esc(said)}</del><br><ins>${esc(better)}</ins>`;
  return pieces.map(({ kind, text }) => (TAGS[kind] ? `<${TAGS[kind]}>${esc(text)}</${TAGS[kind]}>` : esc(text))).join("");
}

/** In a lesson the learner tries to put a mistake right before the answer is shown. */
const isClosed = (fix) => talk.scene.lesson && !fix.open;

function closedCorrection({ fix, recording }, index) {
  return `<div class="fix"><p class="better" lang="${current().speech}">${blur(fix.said, fix.better)}</p><p class="soft">${tryAgain(fix)}</p>
    <div class="links">${canListen() ? `<button data-do="tryFix" data-arg="${index}">${tr`Say it again`}</button>` : ""}${recording ? hearMe(index) : ""}<button data-do="openFix" data-arg="${index}">${tr`Show the answer`}</button></div>
    ${canListen() ? "" : `<form class="type" data-submit="fix"><input id="fixed" name="fixed" aria-label="${tr`Your sentence, put right`}" placeholder="${tr`Write it again`}" autocomplete="off" lang="${current().speech}"><button class="quiet">${tr`Check`}</button></form>`}</div>`;
}

function correction(item, index) {
  const { fix } = item;
  if (isClosed(fix)) return closedCorrection(item, index);
  const tries = fix.result
    ? `${repeated({ units: fix.result, recording: fix.recording }, index)}${fix.reading ? readingNote() : fix.tones ? tonesView(fix.tones, current().tutor) : ""}`
    : "";
  return `<div class="fix"><p class="better" lang="${current().speech}">${amended(fix.said, fix.better)}</p>
    ${fix.pinyin ? `<p class="pinyin">${esc(fix.pinyin)}</p>` : ""}
    <div class="links"><span>${esc(fix.why)}</span><button data-do="hearFix" data-arg="${index}">${tr`Hear it`}</button>${canListen() ? `<button data-do="tryFix" data-arg="${index}">${tr`Say it`}</button>` : ""}${item.recording ? hearMe(index) : ""}</div>${tries}</div>`;
}

function controls() {
  const t = talk;
  const busy = t.mood === "thinking";
  const on = t.mood === "listening";
  const off = busy ? "disabled" : "";
  const newest = t.lines.findLastIndex((x) => x.who !== "me" && x.ready);
  const status = on ? t.partial || tr`Listening` : busy ? tr`${t.scene.person?.name ?? current().tutor} is thinking` : t.done ? (t.scene.lesson ? tr`You did it. Press End to finish the lesson.` : tr`You did it. Carry on, or press End for your recap.`) : "";
  return `
    ${t.problem ? `<div class="row"><p class="problem">${esc(t.problem)}</p><button class="quiet" data-do="retry">${tr`Try again`}</button></div>` : ""}
    <p class="live ${on && t.partial ? "words" : ""}" id="live">${esc(status)}</p>
    ${keys(`<button data-do="hint" aria-expanded="${t.showHint}" ${t.lines.at(-1)?.hint && !busy ? "" : "disabled"}>${tr`Help me`}</button>${again(newest, newest < 0 || on ? "disabled" : "")}`, micKey("mic", on, busy), `${t.typing || !canListen() ? `<form class="type" data-submit="type"><input id="typed" name="typed" aria-label="${tr`Type your answer`}" placeholder="${tr`Type your answer`}" autocomplete="off" lang="${current().speech}" ${off}><button class="quiet" ${off}>${tr`Send`}</button></form>` : `<button data-do="typing">${tr`Type instead`}</button>`}`)}`;
}

// ---- Stories -----------------------------------------------------------------

const STEPS = { listen: "Listen", read: "Read along", tell: "Tell it" };

function storyScreen() {
  const t = telling;
  if (t.step === "after") return afterStory();
  return `<div class="talk story" data-words="${t.step === "listen" ? "some" : "more"}" id="talk">
    ${under(`<span lang="${current().speech}">${esc(t.story.title)}</span>`, `${t.step === "read" ? `<button data-do="translations">${translationsLabel()}</button>` : ""}${leave("stories")}`)}
    <div class="scene"><ol class="steps" id="steps">${storySteps()}</ol>${stage(t.mood, t.face)}<div class="hint"></div></div>
    <div class="lines" id="lines">${storyLines()}</div>
    <div class="controls" id="controls">${storyControls()}</div></div>`;
}

const storySteps = () => Object.entries(STEPS).map(([id, label]) => `<li><button data-do="storyStep" data-arg="${id}" ${telling.step === id ? 'aria-current="step"' : ""}>${tr(label)}</button></li>`).join("");

function storyLines() {
  const { step, story, at } = telling;
  if (step === "tell") return tellingLines();
  const { part } = story.lines[at];
  const chinese = store.state.current === "zh";
  const { speech } = current();
  const shown = story.lines.map((line, i) => ({ ...line, i })).filter((line) => line.part === part);
  const dots = `<p class="dots" role="img" aria-label="${tr`Part ${part + 1} of ${story.parts}`}">${Array.from({ length: story.parts }, (_, i) => `<i class="${i < part || telling.ended ? "past" : i === part ? "now" : ""}"></i>`).join("")}</p>`;
  if (step === "listen") return `${dots}<p class="say long unread" aria-label="${tr`The text is hidden while you listen`}">${unread(shown.map((x) => x.text).join(chinese ? "" : " "))}</p>`;
  const now = story.lines[at];
  return `${dots}<p class="passage" lang="${speech}">${shown.map((x) => `<button data-do="storyLine" data-arg="${x.i}" ${x.i === at ? 'aria-current="true"' : ""}>${esc(x.text)}</button>`).join(chinese ? "" : " ")}</p>
    <div class="stack gloss">${now.pinyin ? `<p class="pinyin">${esc(now.pinyin)}</p>` : ""}${store.state.translations ? `<p class="soft">${esc(now.english)}</p>` : ""}</div>`;
}

function tellingLines() {
  const { said, help, story } = telling;
  const { speech } = current();
  return `${said.length ? `<p class="told" lang="${speech}">${said.map((x) => esc(x.text)).join(store.state.current === "zh" ? "，" : " ")}</p>` : `<p class="say long">${tr`Tell the story in your own words`}</p><p class="soft">${tr`Simple sentences are fine, and pauses too. Mistakes are put right at the end.`}</p>`}
    ${help ? `<div class="tutor"><p class="say long" lang="${speech}">${esc(help.question)}</p>${help.pinyin ? `<p class="pinyin">${esc(help.pinyin)}</p>` : ""}${store.state.translations ? `<p class="soft">${esc(help.english)}</p>` : ""}</div>` : ""}`;
}

function storyControls() {
  const t = telling;
  if (t.step === "tell") return tellingControls();
  const next = t.step === "listen" ? ["read", tr`Read along`] : ["tell", tr`Now tell it`];
  const status = t.playing ? "" : t.ended ? (t.step === "listen" ? tr`Now hear it once more, with the text.` : tr`Your turn.`) : tr`Paused`;
  return `<p class="live" id="live">${status}</p>
    <div class="keys"><div class="left"><button data-do="storyBack">${tr`Back a little`}</button><button data-do="storySlow" aria-pressed="${t.slow}">${t.slow ? tr`Normal speed` : tr`Slower`}</button></div>
      <button class="mic" data-do="storyPlay" aria-label="${t.playing ? tr`Pause` : t.ended ? tr`Play again` : tr`Play`}" title="${tr`Space`}">${t.playing ? PAUSE : PLAY}</button>
      <div class="right"><button class="${t.ended ? "primary" : "quiet"}" id="next" data-do="storyStep" data-arg="${next[0]}">${next[1]}</button></div></div>`;
}

function tellingControls() {
  const t = telling;
  const on = t.mood === "listening";
  const off = t.mood === "thinking" ? "disabled" : "";
  return `${t.problem ? `<p class="problem">${esc(t.problem)}</p>` : ""}
    <p class="live ${on && t.partial ? "words" : ""}" id="live">${esc(on ? t.partial || tr`Listening. Take your time.` : off ? tr`${NAME} is thinking` : "")}</p>
    ${keys(`<button data-do="helpStory" ${off}>${tr`Help me`}</button>`, canListen() ? `<button class="mic ${on ? "on" : ""}" data-do="tellStory" aria-label="${on ? tr`Stop listening` : tr`Speak`}" title="${tr`Space`}" ${off}>${MIC}</button>` : "", `${t.typing || !canListen() ? `<form class="type" data-submit="told"><input id="typed" name="typed" aria-label="${tr`Type the story, sentence by sentence`}" placeholder="${tr`Type a sentence`}" autocomplete="off" lang="${current().speech}"><button class="quiet">${tr`Add`}</button></form>` : `<button data-do="typeStory">${tr`Type instead`}</button>`}<button class="${t.said.length ? "primary" : "quiet"}" data-do="storyTold" ${t.said.length ? "" : "disabled"}>${tr`I'm finished`}</button>`)}`;
}

const knownCard = (word) => store.lang().cards.some((c) => c.front === word.front);

/** After the telling: what was told, what to put right, and the words to keep. */
function afterStory() {
  const t = telling;
  const { result, error } = t;
  const good = result && t.enough;
  const title = error ? tr`No answer yet` : !result ? tr`Listening back` : good ? tr`Well told` : tr`A good start`;
  return `${nav(`<span class="where">${flag(store.state.current)}${capital(language())}</span>`)}${poster(title, stage(result || error ? "idle" : "thinking", error ? "broken" : good ? "proud" : "calm"), `<div class="recap">${toldView()}${wordsView()}</div>
    <div class="row">${result && !good ? `<button class="quiet" data-do="tellAgain">${tr`Tell it again`}</button>` : ""}<button class="primary" id="next" data-do="keepWords">${keepText()}</button></div>`)}`;
}

function keepText() {
  const { size } = telling.keeping;
  return !size ? tr`Finish` : size === 1 ? tr`Keep 1 card and finish` : tr`Keep ${size} cards and finish`;
}

function toldView() {
  const t = telling;
  if (t.error) return `<div class="pane"><h2>${tr`Your story`}</h2><p class="problem">${esc(t.error)}</p><button class="link" data-do="weighStory">${tr`Try again`}</button></div>`;
  if (!t.result) return `<div class="pane"><h2>${tr`Your story`}</h2><p class="soft">${tr`${NAME} is going over what you told.`}</p></div>`;
  const { told, went_well: well } = t.result;
  const missing = told.indexOf(false);
  const fixes = t.said.filter((x) => x.fix);
  return `<div class="pane"><h2>${tr`${told.filter(Boolean).length} of ${told.length} parts told`}</h2><p>${esc(well)}</p>${missing < 0 ? "" : `<p class="soft"><span class="tag">${tr`You left out`}</span>${esc(t.story.lines.filter((l) => l.part === missing).map((l) => l.english).join(" "))}</p>`}</div>
    <div class="pane"><h2>${tr`Put right`}</h2>${fixes.length ? `<ul>${fixes.map((x) => `<li><span class="amended" lang="${current().speech}">${amended(x.fix.said, x.fix.better)}</span>${x.fix.pinyin ? `<br><span class="pinyin">${esc(x.fix.pinyin)}</span>` : ""}<br><span class="soft">${esc(x.fix.why)}</span> <button class="link" data-do="hearTold" data-arg="${t.said.indexOf(x)}">${tr`Hear it`}</button></li>`).join("")}</ul>` : `<p class="soft">${t.unchecked ? tr`Your sentences could not all be checked.` : tr`Nothing. Every sentence was right.`}</p>`}</div>`;
}

const wordsView = () => `<div class="pane"><h2>${tr`New words`}</h2><p class="soft">${tr`Take away the ones you know. The rest return tomorrow in Review.`}</p>
  <div class="keepers">${telling.story.words.map((w, i) => `<button data-do="keepWord" data-arg="${i}" aria-pressed="${telling.keeping.has(i)}" ${knownCard(w) ? "disabled" : ""}><b lang="${current().speech}">${esc(w.front)}</b>${w.pinyin ? ` <span class="pinyin">${esc(w.pinyin)}</span>` : ""} <span class="soft">${esc(w.back)}${knownCard(w) ? tr`, already a card` : ""}</span></button>`).join("")}</div></div>`;

function recapScreen() {
  const r = recap.result;
  const top = nav(`<span class="where">${flag(store.state.current)}${capital(language())}</span>`);
  if (recap.busy) return `${top}${poster(tr`Writing your recap`, stage("thinking"), `<p class="soft">${tr`${current().tutor} is going over the conversation.`}</p>`)}`;
  if (recap.error) return `${top}${poster(tr`No recap yet`, stage("idle", "broken"), `<p class="problem">${esc(recap.error)}</p><div class="row"><button class="primary" data-do="finishRecap">${tr`Try again`}</button><button class="quiet" data-do="go" data-arg="home">${tr`Later`}</button></div>`)}`;
  const { lesson, passed, opened } = recap;
  return `${top}${poster(!lesson ? tr`Well said` : passed ? tr`Lesson complete` : tr`Almost there`, stage("idle", lesson && !passed ? "calm" : "proud"), `${opened?.length ? `<p><span class="tag">${tr`Unlocked`}</span>${esc(opened.join(", "))}</p>` : lesson && !passed ? `<p>${tr`The aim was not reached yet, so the lesson stays open.`}</p>` : ""}<div class="recap">
    <div class="pane"><h2>${tr`Went well`}</h2><p>${esc(r.went_well)}</p><p class="soft">${esc(r.summary)}</p></div>
    <div class="pane"><h2>${tr`Next time`}</h2><p>${esc(r.next_focus)}</p>${r.memory && recap.person ? `<p class="soft">${tr`What ${esc(recap.person.name)} will remember: ${esc(toYou(r))}`}</p>` : ""}</div>
    ${recap.added ? `<div class="pane"><h2>${tr`${NAME} will remember`}</h2>${r.memory.trim() ? `<p>${esc(toYou(r))}</p>` : ""}${recap.added.length ? `<ul>${recap.added.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}<p class="small soft">${tr`You can change this in Progress.`}</p></div>` : ""}
    ${r.cards.length ? `<div class="pane"><h2>${tr`New cards`}</h2><ul>${r.cards.map((c) => `<li><b lang="${current().speech}">${esc(c.front)}</b> ${c.pinyin ? `<span class="pinyin">${esc(c.pinyin)}</span>` : ""} <span class="soft">${esc(c.back)}</span></li>`).join("")}</ul></div>` : ""}</div>
    <div class="row">${lesson && !passed ? `<button class="quiet" data-do="useLesson" data-arg="${lesson}">${tr`Try the situation again`}</button>` : ""}${lesson ? `<button class="primary" data-do="go" data-arg="lessons">${tr`To the lessons`}</button>` : `<button class="primary" data-do="go" data-arg="home">${tr`Done`}</button>`}</div>`)}`;
}

function practiseScreen() {
  return `${under(tr`Practice`, leave())}<div class="card-page">${stage(drill.mood, drill.face)}<div class="body" id="drill">${practising()}</div></div>`;
}

function practising() {
  const d = drill;
  const { speech } = current();
  const item = d.items[d.at];
  if (isOver(d)) return practised();
  if (!item) return d.error
    ? `<h1>${tr`No exercises yet`}</h1><p class="problem">${esc(d.error)}</p><button class="primary" data-do="moreExercises">${tr`Try again`}</button>`
    : `<h1>${tr`Writing your exercises`}</h1><p class="soft">${tr`New sentences that need the same point.`}</p>`;
  const asked = item.english === undefined
    ? `<p class="tag">${tr`You said. Now say it right.`}</p><p class="ask" lang="${speech}">${blur(d.mistake.said, d.mistake.better)}</p>`
    : `<p class="tag">${tr`Say in ${language()}`}</p><h1 class="ask">${esc(item.english)}</h1>`;
  const text = `<p class="soft">${esc(d.mistake.pattern)}, <span>${d.written ? tr`${d.at + 1} of ${d.items.length}` : tr`sentence ${d.at + 1}`}</span></p>
    ${d.verdict && item.english === undefined ? "" : `<div class="stack">${asked}</div>`}`;
  return d.verdict ? verdict(d, text) : task(text, answering(d, "sayExercise", "exercise"));
}

/** The microphone and the box for an answer. `say` and `submit` name what they do, `left` is what else can be done. */
function answering(d, say, submit, left = "") {
  const on = d.mood === "listening";
  const busy = d.mood === "thinking";
  return `${d.problem ? `<p class="problem">${esc(d.problem)}</p>` : ""}${d.unsure && !on && !busy ? `<p>${unsureNote()}</p>` : ""}
    <p class="live" id="live">${esc(on ? d.partial || tr`Listening` : busy ? tr`Checking` : "")}</p>
    ${keys(left, micKey(say, on, busy), `<form class="type" data-submit="${submit}"><input id="exercise" name="exercise" aria-label="${tr`Type your answer`}" placeholder="${tr`Or type it`}" autocomplete="off" lang="${current().speech}" value="${esc(d.said ?? "")}" ${busy ? "disabled" : ""}><button class="quiet" ${busy ? "disabled" : ""}>${tr`Check`}</button></form>`)}`;
}

function verdict(d, text) {
  const { verdict: v, said } = d;
  const { speech } = current();
  return task(`${text}<div class="fix">${v.right ? `<p class="tag">${tr`Right`}</p>` : ""}<p class="better ask" lang="${speech}">${v.right ? esc(said) : amended(said, v.better)}</p>
      ${v.pinyin ? `<p class="pinyin">${esc(v.pinyin)}</p>` : ""}${v.why ? `<p>${esc(v.why)}</p>` : ""}</div>`,
    keys(`<button data-do="hearExercise">${tr`Hear it`}</button>${hearAnswer(d)}${v.right ? "" : `<button data-do="repeatExercise">${tr`Say it again`}</button>`}`, "", onward("nextExercise")));
}

function practised() {
  const d = drill;
  const result = d.grade.settled
    ? tr`Put right. You passed three times on different days, so it leaves your list. If it comes back in a conversation, so does the practice.`
    : !d.passed
      ? tr`It stays on your list. Try again whenever you like.`
      : d.grade.counted
        ? tr`Passed ${d.grade.passed} of ${store.PASSES} times. It comes back on ${store.localDay(d.grade.due)}.`
        : tr`Passed. It counts again on the day it is due.`;
  const other = store.dueMistakes(store.lang()).some((m) => m.pattern !== d.mistake.pattern);
  return `<p class="soft">${esc(d.mistake.pattern)}</p><h1>${tr`${d.right} of ${d.items.length} right`}</h1><p>${result}</p>
    <div class="row"><button class="primary" data-do="useIt">${tr`Use it in an encounter`}</button>
    ${d.passed ? "" : `<button class="quiet" data-do="practiseAgain">${tr`Practise again`}</button>`}${other ? `<button class="quiet" data-do="practise" data-arg="next">${tr`Next mistake`}</button>` : ""}</div>`;
}

function reviewScreen() {
  const due = store.dueCards(store.lang());
  if (!review && !due.length) {
    const all = store.lang().cards.length;
    return `${nav()}${poster(tr`Nothing due`, stage("idle", all ? "proud" : "calm"), `<p class="soft">${all ? tr`All ${all} ${language()} cards are resting. They come back when it is time.` : tr`Cards appear here after each lesson and conversation.`}</p>`)}`;
  }
  // Without a recognizer there is no answering aloud, which is what the cards are for.
  if (lacksHearing()) return `${nav()}${poster(tr`Say it aloud`, stage("idle", "curious"), `<p>${tr`The cards are answered by speaking, and Orbish cannot hear ${language()} yet.`}</p><button class="primary" data-do="downloadHearing">${tr`Download listening for this PC, ${HEARING_SIZE[store.state.current]}`}</button>`)}`;
  review ??= takeCard(due[0]);
  const { card, turned, verdict: answer } = review;
  return `${nav()}<div class="card-page review">${stage(review.mood, review.face)}<div class="body">
    <div class="deck" data-more="${Math.min(due.filter((c) => c !== card).length, 2)}"><div class="card ${turned ? "turned" : ""}" id="card">
      <div class="side front" id="front" ${turned ? "inert" : ""}><p class="tag">${tr`Say in ${language()}`}</p><p class="word">${esc(card.back)}</p><p class="tag">${due.length === 1 ? tr`1 card left` : tr`${due.length} cards left`}</p></div>
      <div class="side back" id="back" ${turned ? "" : "inert"}>${answer ? cardBack() : ""}</div></div></div>
    <div class="answer" id="answer">${cardControls()}</div></div></div>`;
}

/** The side with the answer. */
function cardBack() {
  const { card, verdict: v, said, units } = review;
  const { speech } = current();
  const other = v.right && v.better !== card.front; // not when it only sounds the same
  return `<p class="tag">${v.right ? tr`Right` : said ? tr`Not yet` : tr`Here it is`}</p>
    <div><p class="word" lang="${speech}">${units ? marked(units, store.state.current === "zh") : esc(card.front)}</p>${card.pinyin ? `<p class="pinyin">${esc(card.pinyin)}</p>` : ""}<p>${esc(card.back)}</p></div>
    <div class="small">${said && (other || !v.right) ? `<p>${v.right ? tr`You said it another way` : tr`${NAME} heard`}: <span lang="${speech}">${esc(said)}</span></p>` : ""}${!v.right && said && v.why ? `<p>${esc(v.why)}</p>` : ""}${card.example ? `<p lang="${speech}">${esc(card.example)}</p>` : ""}</div>`;
}

function cardControls() {
  const { verdict: v, mood, said, partial, problem, units } = review;
  const on = mood === "listening";
  const mic = micKey("sayCard", on, mood === "thinking");
  const giveUp = skip("giveUpCard", tr`I don't know`, review);
  if (!v) return canListen()
    ? task("", `${problem ? `<p class="problem">${esc(problem)}</p>` : ""}<p class="live" id="live">${esc(on ? partial || tr`Listening` : mood === "thinking" ? tr`Checking` : review.unsure ? unsureNote() : tr`Say it aloud, and the card turns over`)}</p>${keys(giveUp, mic, "")}`)
    : task("", answering(review, "sayCard", "card", giveUp));
  const heard = units ? (units.every((u) => u.heard) ? tr`Every word was understood.` : tr`Underlined parts were not recognized.`) : v.right ? "" : tr`Now say it once yourself`;
  return task(`<div class="links">${!v.right && said ? `<button data-do="misheard">${tr`I said it right, ${NAME} misheard`}</button>` : ""}${reportButton()}</div>`,
    `<p class="live" id="live">${esc(on ? partial || tr`Listening` : heard)}</p>${keys(`<button data-do="hearCard">${tr`Hear it`}</button>${hearAnswer(review)}`, mic, onward("nextCard"))}`);
}

function progressScreen() {
  const p = store.lang();
  const days = store.streak();
  return `${nav()}<div class="page"><div class="wide"><h1>${tr`Progress`}</h1>
    <div class="figures"><p>${strong(days)}${days === 1 ? tr`day in a row` : tr`days in a row`}</p><p><b>${store.minutesSince(p, 7)}</b>${tr`minutes this week`}</p><p><b>${p.cards.filter((c) => c.streak >= 3).length}</b>${tr`words settled`}</p>${stage("idle", days ? "proud" : "calm")}</div>
    <div class="columns"><div class="pile"><div class="pane"><h2>${tr`Keeps going wrong`}</h2>${p.mistakes.length ? `<ul>${p.mistakes.map((m, i) => `<li><b>${esc(m.pattern)}</b><br><span class="amended">${amended(m.said, m.better)}</span><br>${m.passed ? `<span class="soft small">${tr`Passed ${m.passed} of ${store.PASSES} times`}</span><br>` : ""}<button class="link" data-do="practiseThis" data-arg="${i}">${tr`Practise this`}</button></li>`).join("")}</ul>` : `<p class="soft">${tr`No recurring mistakes recorded.`}</p>`}
      ${p.settled.length ? `<h2 class="later">${tr`Put right`}</h2><ul>${p.settled.slice(-10).reverse().map((m) => `<li><b>${esc(m.pattern)}</b> <span class="soft small">${store.localDay(m.at)}</span><br>${esc(m.better)}</li>`).join("")}</ul>` : ""}</div>
    <div class="pane"><h2>${tr`People you have met`}</h2>${p.people.length ? `<ul>${p.people.map((who, i) => `<li><b>${esc(who.name)}</b>, ${esc(who.role)}<br><span class="soft">${esc(toYou(who.met.at(-1)))}</span><div class="row"><button class="link" data-do="meetAgain" data-arg="${i}">${tr`Meet again`}</button><button class="danger" data-do="forgetPerson" data-arg="${i}">${tr`Forget`}</button></div></li>`).join("")}</ul>` : `<p class="soft">${tr`Nobody yet. Random encounters bring them.`}</p>`}</div></div>
    <div class="pile"><div class="pane" id="memory">${memoryView()}</div>
    <div class="pane"><h2>${tr`What you did`}</h2>${p.sessions.length ? `<ul>${p.sessions.slice(-10).reverse().map((s) => `<li><b>${esc(tr(s.title))}</b> <span class="soft small">${store.localDay(s.at)}, ${tr`${Math.max(1, Math.round(s.minutes))} min`}</span>${s.summary ? `<br>${esc(s.summary)}` : ""}</li>`).join("")}</ul>` : `<p class="soft">${tr`None yet.`}</p>`}</div></div></div></div></div>`;
}

let changing = null; // the place of the fact that is being changed

/** What Orby remembers, to look at, put right and forget. Facts and plans count in every language. */
function memoryView() {
  const { facts, talks, ahead } = store.state.memory;
  const gone = (kind, i) => `<button class="danger" data-do="forget" data-arg="${kind} ${i}">${tr`Forget`}</button>`;
  const fact = (f, i) => (i === changing
    ? `<li><form class="type" data-submit="changeFact"><input id="fact" name="fact" maxlength="200" value="${esc(f)}" aria-label="${tr`What ${NAME} remembers`}" autocomplete="off"><button class="quiet">${tr`Save`}</button></form></li>`
    : `<li class="row"><span class="grow">${esc(f)}</span><button class="link" data-do="changeFact" data-arg="${i}">${tr`Change`}</button>${gone("facts", i)}</li>`);
  const part = (title, items) => (items.length ? `<h2 class="later">${title}</h2><ul>${items.join("")}</ul>` : "");
  const dated = (kind) => ({ x, i }) => `<li class="row"><span class="grow">${esc(x.text ?? toYou(x))} <span class="soft small">${store.localDay(x.at)}</span></span>${gone(kind, i)}</li>`;
  return `<h2>${tr`What ${NAME} remembers`}</h2>${facts.length ? `<ul>${facts.map(fact).join("")}</ul>` : `<p class="soft">${tr`Nothing about you yet. ${NAME} learns it when you just talk, or you can write it here.`}</p>`}
    <form class="type" data-submit="addFact"><input name="fact" maxlength="200" placeholder="${tr`Plays the guitar`}" aria-label="${tr`Something ${NAME} should know about you`}" autocomplete="off"><button class="quiet">${tr`Add`}</button></form>
    ${part(tr`${NAME} will ask about`, ahead.map((x, i) => ({ x, i })).map(dated("ahead")))}
    ${part(tr`Your conversations`, talks.map((x, i) => ({ x, i })).filter(({ x }) => x.id === store.state.current).slice(-5).reverse().map(dated("talks")))}`;
}

function remembered() {
  store.save();
  $("#memory").innerHTML = memoryView();
}

function settingsScreen() {
  const s = store.state;
  const p = store.lang();
  return `${nav()}<div class="page"><div class="wide"><h1>${tr`Settings`}</h1><div class="columns"><div class="stack pane">
    ${tongueChoice()}
    <label>${tr`${capital(language())} level for free talking`}<select id="setLevel" data-change="level">${p.level ? "" : `<option value="" selected disabled>${tr`Not set`}</option>`}${levelOptions(p.level)}</select></label>
    <label>${tr`Why you are learning ${language()}`}<input id="setGoal" data-change="goal" maxlength="200" value="${esc(p.goal)}"></label>
    <button class="quiet" data-do="welcomeAgain">${tr`Change topics, daily minutes and lesson level`}</button>
    <label>${tr`Speaking speed`}<select id="rate" data-change="rate">${[[0.7, tr`Slow`], [0.9, tr`Unhurried`], [1, tr`Normal`], [1.15, tr`Fast`]].map(([v, n]) => `<option value="${v}" ${v === s.rate ? "selected" : ""}>${n}</option>`).join("")}</select></label>
    <label>${tr`Your answer ends after a silence of`}<select id="pause" data-change="pause">${[[1000, tr`1 second`], [1500, tr`1.5 seconds`], [2200, tr`2.2 seconds`], [3500, tr`3.5 seconds`]].map(([v, n]) => `<option value="${v}" ${v === s.pause ? "selected" : ""}>${n}</option>`).join("")}</select></label>
    <label class="check"><input id="handsFree" type="checkbox" data-change="handsFree" ${s.handsFree ? "checked" : ""}>${tr`Hands-free: listen as soon as the tutor stops`}</label>
    <label class="check"><input id="sounds" type="checkbox" data-change="sounds" ${s.sounds ? "checked" : ""}>${tr`Sounds for right and wrong answers`}</label>
    <label class="check"><input id="motion" type="checkbox" data-change="motion" ${s.motion ? "checked" : ""}>${tr`Moving orb: its light and outline change`}</label>
    <label class="check"><input id="lights-on" type="checkbox" data-change="lights" ${s.lights ? "checked" : ""}>${tr`Moving lights behind the screens`}</label>
    <label>${tr`${capital(language())} voice`}<select id="voice" data-change="voice">${voiceOptions()}</select></label>
    <button class="quiet" data-do="tryVoice">${tr`Hear this voice`}</button>
    ${ownVoices === "missing" ? `<button class="quiet" data-do="downloadVoices">${tr`Download ${NAME}'s own voices, ${VOICES_SIZE}`}</button>` : ""}
    ${lacksHearing() ? `<button class="quiet" data-do="downloadHearing">${tr`Download ${language()} listening, ${HEARING_SIZE[store.state.current]}`}</button>` : ""}
    <label>${tr`Language model`}<select id="model" data-change="model">${Object.entries(MODELS).map(([id, m]) => `<option value="${id}" ${id === s.model ? "selected" : ""}>${m.name} · ${tr(m.note)}</option>`).join("")}</select></label>
    </div><div class="stack pane">
    <div class="stack"><h2>${tr`Performance`}</h2><p id="engine">${performanceText()}</p>${pace ? `<p class="soft">${paceText()}</p>` : ""}
      <button class="quiet" data-do="report">${tr`Copy a performance report`}</button></div>
    ${reportedView()}<div class="stack"><h2>${tr`Your data`}</h2><p class="small soft">${tr`Everything stays on this PC: the language model, your conversations, your voice and your learning data. The internet is only used for downloads.`}</p>
      <button class="quiet" data-do="backup">${tr`Save a backup file`}</button>
      ${fromFile()}<div class="stack" id="copies">${copiesView()}</div>
      <button class="danger" data-do="erase">${eraseArmed ? tr`Press again to erase everything, the copies too` : tr`Erase all learning data`}</button></div></div></div></div></div>`;
}

const fromFile = () => `<label class="quiet file">${tr`Restore from a backup file`}<input id="backup" type="file" accept=".json,.txt" class="unseen" data-change="backup"></label>`;

let kept = []; // the copies that Orbish made by itself: { name, day }

const longDay = (day) => new Date(`${day}T12:00`).toLocaleDateString(tongue() === "en" ? "en-GB" : tongue(), { weekday: "long", day: "numeric", month: "long" });

const copiesView = () => (kept.length ? `<p class="small soft">${tr`Orbish also keeps a copy of each of the last seven days on which you used it. What a copy replaces is kept too.`}</p>
  <ul>${kept.map(({ name, day }) => `<li class="row"><span class="grow">${day ? tr`End of ${longDay(day)}` : tr`Before you last restored`}</span><button class="quiet" data-do="useCopy" data-arg="${name}">${tr`Go back to it`}</button></li>`).join("")}</ul>` : `<p class="small soft">${tr`Orbish also keeps a copy of each of the last seven days on which you used it. There is none yet.`}</p>`);

async function showCopies() {
  kept = await store.copies().catch((error) => (console.warn(error), []));
  if ($("#copies")) $("#copies").innerHTML = copiesView();
}

/** Stands in for the whole app if the data file is damaged. */
async function damagedScreen() {
  view = "damaged";
  app.innerHTML = `${header()}<div class="page"><div class="wide"><div class="stack"><h1>${tr`Your data could not be read`}</h1><p>${tr`The file is damaged. Go back to a copy to continue. The damaged file is kept in the folder copies, beside data.json, in the Orbish folder under AppData, Roaming.`}</p>
    <div class="stack" id="copies"></div><div class="row">${fromFile()}<button class="quiet" data-do="startAnew">${tr`Start with nothing`}</button></div></div></div></div>`;
  await showCopies();
}

/** Puts a backup in the place of the data. */
async function restoreFrom(reading) {
  let text;
  let saved;
  try {
    text = await reading;
    saved = await store.restore(text);
  } catch (error) {
    console.warn(error);
    return toast(text === undefined ? tr`The backup could not be read. Nothing was changed.` : tr`That is not an Orbish backup, or your data could not be set aside. Nothing was changed.`);
  }
  if (view === "damaged") return saved && location.reload();
  recoverTalks();
  recovered = false;
  speakTongue();
  dressUp();
  render();
  if (saved) toast(tr`Restored. What was there before is among the copies.`);
  showCopies();
}

/** The phrases that seemed wrong. They rest until they are put back. */
function reportedView() {
  const all = Object.entries(store.state.languages).flatMap(([id, l]) => l.reported.map((x) => ({ ...x, speech: LANGUAGES[id].speech })));
  if (!all.length) return "";
  return `<div class="stack"><h2>${tr`Reported phrases`}</h2><p class="small soft">${tr`They rest until you put them back. Nothing is sent: copy the list to pass it on.`}</p>
    <ul>${all.map((x) => `<li class="row"><span class="grow"><b lang="${x.speech}">${esc(x.front)}</b><br><span class="soft">${esc(x.back)}</span></span><button class="quiet" data-do="putBack" data-arg="${esc(x.front)}">${tr`Put back`}</button></li>`).join("")}</ul>
    <button class="quiet" data-do="copyReported">${tr`Copy the list`}</button></div>`;
}

const voiceOptions = () => {
  const all = voice.voiceNames(store.state.current);
  if (!all.length) return `<option>${tr`None yet`}</option>`;
  return all.map((name) => `<option value="${esc(name)}" ${name === store.state.voices[store.state.current] ? "selected" : ""}>${name === voice.OWN ? `${current().tutor}, on this PC` : esc(name)}</option>`).join("");
};

let eraseArmed = false;

const SCREENS = { setup: setupScreen, home, welcome: welcomeScreen, situations: situationsScreen, stories: storiesScreen, story: storyScreen, lessons: lessonsScreen, quiz: quizScreen, encounter: encounterScreen, talk: talkScreen, recap: recapScreen, practise: practiseScreen, review: reviewScreen, progress: progressScreen, shop: shopScreen, settings: settingsScreen };

let rendered; // the screen that is shown

function render() {
  const { top, of } = { top: $(".page")?.scrollTop, of: rendered };
  app.innerHTML = SCREENS[view]();
  rendered = view;
  // A change on a page does not send the learner back to its top.
  if (top && of === view && $(".page")) $(".page").scrollTop = top;
  enliven($("#stage"), store.state.motion);
  showLights(store.state.lights, loud);
  if (view === "talk") scrollDown();
  if (view === "situations" || view === "stories") showPick($(".picks [aria-pressed=true]"));
  if (view === "lessons") showNode();
}

/** How much is being said, from 0 to 1: the lights swell while Orby speaks, and a little while it listens. */
function loud() {
  const mood = $("#stage")?.classList;
  return mood?.contains("talking") ? 0.35 + 0.65 * voice.openness() : mood?.contains("listening") ? 0.55 : 0;
}

/** Brings the chosen lesson into the middle of the map. */
function showNode() {
  const node = $(".node[aria-pressed=true]");
  const map = $("#map");
  if (node) map.scrollLeft = node.offsetLeft - map.clientWidth / 2;
}

const scrollDown = () => {
  const lines = $("#lines");
  lines.scrollTop = lines.scrollHeight;
};

/** Remembers what is being typed. Call the result once the fields have been drawn anew. */
function keepTyping(...ids) {
  const kept = ids.map((id) => {
    const box = $(`#${id}`);
    return box && { id, value: box.value, at: document.activeElement === box ? box.selectionStart : null };
  });
  return () => kept.forEach((old) => {
    const box = old && $(`#${old.id}`);
    if (!box) return;
    box.value = old.value;
    if (old.at === null) return;
    box.focus();
    box.setSelectionRange(old.at, old.at);
  });
}

/** Redraws the conversation without restarting the drawing's animation. */
function refreshTalk() {
  if (view !== "talk") return;
  setStage($("#stage"), talk.mood, talk.face);
  const { scrollTop } = $("#lines");
  const restore = keepTyping("typed", "heard", "fixed");
  $("#talk").dataset.words = amountOfWords();
  $("#lines").innerHTML = lines();
  $("#history").textContent = historyLabel();
  $("#hide").textContent = hideLabel();
  $("#aim").innerHTML = aim();
  $("#hint").innerHTML = hint();
  $("#controls").innerHTML = controls();
  restore();
  if (talk.follow) scrollDown();
  else $("#lines").scrollTop = scrollTop;
}

// ---- Conversation ----------------------------------------------------------

/** Makes up an encounter. `wish` may name a `person` met before or a mistake to `practise`. */
async function surprise(wish = {}) {
  encounter?.abort.abort();
  const mine = (encounter = { busy: true, abort: new AbortController(), wish });
  go("encounter");
  try {
    const profile = store.lang();
    mine.scene = await inventEncounter({ ...request(mine.abort.signal), profile, person: whoReturns(profile.people), ...wish });
  } catch (error) {
    if (error.name === "AbortError") return;
    if (!(error instanceof TutorError)) console.error(error);
    mine.error = error instanceof TutorError ? error.message : tr`Something went wrong.`;
  }
  mine.busy = false;
  if (view === "encounter" && encounter === mine) render();
}

function startTalk(scene, hide = false) {
  const start = beginning(store.state.memory, scene, store.state.topics);
  talk = {
    start,
    scene,
    system: systemPrompt(store.state.current, { ...store.learner(), memory: store.state.memory, ...(scene.level && { level: scene.level }) }, scene),
    messages: [{ role: "user", content: start.message }],
    lines: [],
    mood: "thinking",
    face: "calm", // what the tutor feels, one of the faces in stage.js
    partial: "",
    problem: "",
    showHint: false,
    typing: false, // the answer is typed
    history: false, // earlier lines are on screen
    done: false,
    hide, // the tutor's words stay hidden until they are answered
    complicatedAt: 0, // the answer that the complication followed
    follow: true, // keep the newest line in view; off while practising an older one
    startedAt: Date.now(),
    clock: newClock(),
    abort: new AbortController(),
  };
  go("talk");
  tutorAnswers();
}

function setMood(mood) {
  talk.mood = mood;
  refreshTalk();
}

/** Keeps a signal until the tutor has finished speaking. */
function signalLater(t, kind) {
  if (t.mood === "listening") return;
  if (t.signal !== "done") t.signal = kind;
  return settle(t);
}

/** Gives the signal that is waiting, unless somebody is speaking. Resolves when it has sounded. */
function settle(t) {
  if (!live(t) || !t.signal || t.busy || t.mood !== "idle") return;
  const kind = t.signal;
  t.signal = null;
  return signal(kind);
}

/** True while `t` is still the conversation on screen. */
const live = (t) => talk === t;

const noVoice = () => toast(tr`${current().tutor} has no voice yet. Download it in Settings.`);

/** What is kept of a conversation, for its recap. */
const recordOf = ({ scene, startedAt, clock, done, lines }) => ({
  at: startedAt,
  minutes: clock.spent / 60_000,
  title: scene.title,
  done,
  ...(scene.lesson && { lesson: scene.lesson, aim: scene.goal }),
  self: asItself(scene),
  person: scene.person && { name: scene.person.name, role: scene.person.role },
  turns: lines.map((x) => ({ who: x.who === "me" ? "learner" : "tutor", text: x.text, fix: x.fix })),
});

/** Saves the conversation so far, so that closing Orbish does not lose it. */
function keepTalk(t) {
  if (!answers(t)) return;
  store.lang().ongoing = recordOf(t);
  store.save();
}

/** Speaks in the current conversation. Returns { update, result }, as `voice.startSpeaking` does. */
function startSaying(rate = store.state.rate, onStart = () => {}) {
  const t = talk;
  const { current: id, voices } = store.state;
  const speech = voice.startSpeaking(id, {
    rate,
    voiceName: voices[id],
    onStart: () => {
      if (!live(t)) return;
      onStart();
      setMood("talking");
    },
  });
  const result = speech.result.then((how) => {
    if (live(t)) {
      if (t.mood === "talking") setMood("idle");
      settle(t);
      if (how === "missing") noVoice();
    }
    return how;
  });
  return { ...speech, result };
}

const say = (text, rate) => startSaying(rate).update(text, true);

function sayOlder(text, rate) {
  if (voice.isListening()) return;
  talk.follow = false;
  say(text, rate);
}

async function tutorAnswers() {
  const t = talk;
  t.problem = "";
  t.failed = false;
  t.busy = true; // until the reply has been spoken
  t.signal = null;
  t.showHint = false;
  t.follow = true;
  t.face = "calm";
  setMood("thinking");
  const mine = t.lines.findLast((x) => x.who === "me");
  const item = { who: "tutor", text: "", ready: false };
  let speech = null;
  let added = false;
  const asking = performance.now();
  const since = () => (performance.now() - asking) / 1000;
  const mypace = {};

  const onText = (raw) => {
    if (!live(t)) return;
    const reply = partialReply(raw);
    if (!reply) return;
    if (!added) {
      t.lines.push(item);
      added = true;
      mypace.words = since();
      speech = startSaying(undefined, () => {
        mypace.sound = since();
        pace = mypace;
      });
    }
    item.text = reply.value;
    const feeling = reply.complete && partialField(raw, "feeling");
    if (feeling?.complete) t.face = feeling.value;
    // The first sentence is spoken while the rest is still being written.
    speech.update(reply.value, reply.complete);
    refreshTalk();
  };

  try {
    const asked = [...t.messages];
    t.reply = tutorTurn({ ...request(t.abort.signal), system: t.system, messages: asked, onText });
    const value = await t.reply;
    if (!live(t)) return;
    mypace.speed = lastSpeed;
    t.messages.push({ role: "assistant", content: value.reply });
    Object.assign(item, { text: value.reply, pinyin: value.pinyin, translation: value.translation, hint: value.hint, ready: true });
    if (!added) t.lines.push(item);
    if (!value.translation) translateLine(t, item, asked);
    if (mine) correct(t, mine, asked);
    // With a complication ahead, the aim cannot have been reached yet.
    const reached = value.scene_done && (!t.scene.complication || (t.complicatedAt > 0 && t.complicatedAt < answers(t)));
    t.early ||= value.scene_done && !reached;
    t.face = reached && !t.done ? "proud" : value.feeling;
    if (reached && !t.done) signalLater(t, "done");
    if (reached && !t.done) earn("aim");
    t.done ||= reached;
    keepTalk(t);
    if (t.mood === "thinking") t.mood = "idle";
    refreshTalk();
    speech ??= startSaying();
    speech.update(value.reply, true);
    const result = await speech.result;
    t.busy = false;
    // Without a voice there is nothing to hear, so the words are needed.
    if (live(t) && t.hide && (result === "missing" || result === "failed")) {
      item.shown = true;
      refreshTalk();
    }
    await settle(t);
    if (live(t) && result === "done" && store.state.handsFree && canListen() && !(mine?.fix && isClosed(mine.fix)) && t.mood === "idle" && !$("#typed")?.value && document.activeElement !== $("#heard")) listenForAnswer();
  } catch (error) {
    if (!live(t) || error.name === "AbortError") return;
    voice.stopSpeaking();
    if (added) t.lines.splice(t.lines.indexOf(item), 1);
    if (!(error instanceof TutorError)) console.error(error);
    t.failed = true;
    t.busy = false;
    t.signal = null;
    t.problem = error instanceof TutorError ? error.message : tr`Something went wrong. Try again.`;
    t.face = "broken";
    setMood(voice.isListening() ? t.mood : "idle");
  }
}

/** Gives a line of the tutor another translation, when the first said something else. */
async function translateLine(t, item, messages) {
  try {
    item.translation = await translate({ ...request(t.abort.signal), system: t.system, messages, reply: item.text });
    if (live(t)) refreshTalk();
  } catch (error) {
    // No translation is better than a wrong one.
    if (error.name !== "AbortError") console.warn("No translation:", error);
  }
}

/** Checks the learner's sentence while the tutor's reply is being spoken. */
async function correct(t, mine, messages) {
  try {
    mine.fix = await check({ ...request(t.abort.signal), system: t.system, messages, said: mine.text });
    if (!live(t)) return;
    keepTalk(t);
    if (mine.fix) refreshTalk();
    else if (units(mine.text, store.state.current).length >= 3) earn("sentence");
    // By now the learner may have moved on to the next answer.
    if (t.lines.findLast((x) => x.who === "me") === mine) signalLater(t, mine.fix ? "wrong" : "right");
  } catch (error) {
    // The conversation is still good without this correction.
    if (error.name !== "AbortError") console.warn("No correction:", error);
  }
}

const answers = (t) => t.lines.filter((x) => x.who === "me").length;

/** Springs the complication after a few answers, or as soon as the first aim is reached. */
function complicate(t) {
  if (!t.scene.complication || t.complicatedAt || (answers(t) < t.scene.after && !t.early)) return "";
  t.complicatedAt = answers(t);
  return complicationNote(t.scene);
}

async function answer(text, recording) {
  const t = talk;
  touch(t.clock);
  for (const x of t.lines) {
    x.shown = true;
    if (x.fix) x.fix.open = true;
  }
  if (!answers(t)) hasBegun(store.state.memory, t.start);
  t.lines.push({ who: "me", text, recording });
  keepTalk(t);
  setMood("thinking");
  // The learner may answer the first sentence before the reply is all written.
  await t.reply?.catch(() => {}); // tutorAnswers reports its failure
  if (!live(t)) return;
  t.messages.push({ role: "user", content: text + complicate(t) });
  tutorAnswers();
}

/** Records one utterance and passes it to `use`, with its recording if there is one. */
function record(use) {
  const t = talk;
  sounds.hush();
  t.signal = null;
  t.partial = "";
  t.problem = "";
  voice.listen(store.state.current, store.state.pause, {
    onListening: () => live(t) && setMood("listening"),
    onPartial: (text) => {
      if (!live(t)) return;
      t.partial = text;
      const box = $("#live");
      if (!box || !text) return;
      box.textContent = text;
      box.classList.add("words");
    },
    onHeard: (text, recording) => {
      if (!live(t)) return;
      t.mood = "idle";
      use(text, recording);
    },
    onError: (message) => {
      if (!live(t)) return;
      setMood("idle");
      toast(message);
    },
  });
}

// A failed turn leaves the learner's words waiting for an answer.
const awaitingTutor = () => talk.failed;

function listenForAnswer() {
  if (awaitingTutor()) return toast(tr`Press Try again first.`);
  record(answer);
}

/** Follows the tones in a recording, and keeps the result in `place.tones`. */
async function findTones(place, recording, sentence) {
  const t = talk;
  place.reading = true;
  refreshTalk();
  try {
    place.tones = await readTones(recording, sentence, t.abort.signal);
  } catch (error) {
    if (error.name === "AbortError") return;
    console.warn(error);
    toast(tr`The tones could not be read.`);
  }
  place.reading = false;
  if (live(t)) refreshTalk();
}

function closeTalk() {
  const t = talk;
  t.abort.abort();
  voice.cancelListening();
  voice.stopSpeaking();
  sounds.hush();
  talk = null;
  if (!answers(t)) return go("home");
  touch(t.clock);
  finishRecap(concludeTalk(store.lang(), recordOf(t)));
}

/** Counts a conversation that is over, and returns what waits for its recap. */
function concludeTalk(p, { minutes, done, ...entry }, ticks = true) {
  const { at, title, lesson } = entry;
  const passed = Boolean(lesson && done);
  if (lesson) Object.assign(entry, { passed, opened: passed ? finishLesson(lesson, p) : [] });
  p.ongoing = null;
  p.unwritten.push(entry);
  keep({ at, minutes, title, kind: lesson ? (passed ? "use" : "tried") : "talk", lesson, ticks }, p);
  return entry;
}

/** Concludes the conversations during which Orbish was closed. */
function recoverTalks() {
  for (const p of Object.values(store.state.languages)) {
    if (!p.ongoing) continue;
    concludeTalk(p, p.ongoing, store.localDay(p.ongoing.at) === store.localDay());
    recovered = true;
  }
}

const writing = new Map(); // the recaps under way, by the start of their conversations
let recapping = Promise.resolve();

/** Writes the recap of a conversation that waits for it. */
function finishRecap(entry) {
  if (writing.has(entry.at)) {
    recap = writing.get(entry.at);
    return go("recap");
  }
  const { person, lesson, passed, opened } = entry;
  const mine = (recap = { entry, busy: true, person, lesson, passed, opened });
  writing.set(entry.at, mine);
  go("recap");
  // One after the other, because each builds on the record that the last one left. The language may be changed meanwhile.
  const [p, asking] = [store.lang(), request()];
  recapping = recapping.then(() => writeDownRecap(mine, p, asking)).then(() => {
    writing.delete(entry.at);
    if (view === "recap" && recap === mine) render();
  });
}

async function writeDownRecap(mine, p, asking) {
  const { entry } = mine;
  // Before 0.26 it was not kept whether the tutor talked as itself.
  const self = entry.self ?? (!entry.lesson && !entry.person && SCENES.some((s) => asItself(s) && (s.id === entry.sceneId || s.title === entry.title)));
  const known = [...store.state.memory.facts];
  try {
    const result = await writeRecap({
      ...asking,
      self,
      profile: { ...p, facts: known },
      scene: { title: entry.title ?? SCENES.find((s) => s.id === entry.sceneId).title, aim: entry.passed ? undefined : entry.aim }, // before 0.8.0 only the id was kept
      person: entry.person,
      turns: entry.turns,
    });
    if (store.state.languages[asking.id] !== p) throw new Error("the data was replaced");
    store.updateMistakes(p, result.mistakes, asking.id);
    if (entry.person) store.remember(p, entry.person, { at: entry.at, title: entry.title, memory: result.memory, ...(result.told && { told: result.told }) });
    if (self) mine.added = learn(store.state.memory, result, { at: entry.at, id: asking.id, known });
    p.focus = result.next_focus;
    store.addCards(p, result.cards);
    const session = p.sessions.find((s) => s.at === entry.at);
    if (session) session.summary = result.summary;
    // The tutor may have missed that the aim was reached. The recap has read everything again.
    if (result.reached) {
      Object.assign(mine, { passed: true, opened: finishLesson(entry.lesson, p) });
      tick(todaysPlan(p), "use", { lesson: entry.lesson });
      earn("aim");
    }
    p.unwritten = p.unwritten.filter((x) => x !== entry);
    store.save();
    Object.assign(mine, { busy: false, result });
  } catch (error) {
    if (!(error instanceof TutorError)) console.error(error);
    Object.assign(mine, { busy: false, error: error instanceof TutorError ? error.message : tr`Something went wrong.` });
  }
}

// ---- Stories ---------------------------------------------------------------

function startStory(id) {
  const story = inLanguage(STORIES.find((x) => x.id === id), store.state.current);
  telling = {
    story,
    step: "listen",
    at: 0, // the line that is being spoken
    playing: false,
    ended: false,
    slow: false,
    said: [], // what the learner told, piece by piece: { text, fix }
    checks: [], // the corrections under way
    help: null, // Orby's question: { question, english }
    keeping: new Set(story.words.flatMap((w, i) => (knownCard(w) ? [] : [i]))), // the words that become cards
    mood: "idle",
    face: "happy",
    partial: "",
    problem: "",
    abort: new AbortController(),
    clock: newClock(),
    startedAt: Date.now(),
  };
  go("story");
  playStory(0);
}

function refreshStory() {
  if (view !== "story") return;
  if (telling.step === "after") return render();
  const restore = keepTyping("typed");
  setStage($("#stage"), telling.mood, telling.face);
  $("#talk").dataset.words = telling.step === "listen" ? "some" : "more";
  $("#steps").innerHTML = storySteps();
  $("#lines").innerHTML = storyLines();
  $("#controls").innerHTML = storyControls();
  restore();
  if (telling.step === "tell") scrollDown();
}

/** Tells the story from a line on. */
async function playStory(from) {
  const t = telling;
  const { current: id, voices, rate } = store.state;
  const { text, lineAt } = script(t.story, from);
  Object.assign(t, { at: from, playing: true, ended: false, mood: "thinking", face: "happy" });
  refreshStory();
  const speech = voice.startSpeaking(id, {
    rate: t.slow ? 0.6 : rate,
    voiceName: voices[id],
    onPart: (place) => {
      if (telling !== t || t.speech !== speech) return;
      touch(t.clock);
      Object.assign(t, { at: lineAt(place), mood: "talking" });
      refreshStory();
    },
  });
  t.speech = speech;
  speech.update(text, true);
  const how = await speech.result;
  if (telling !== t || t.speech !== speech) return;
  Object.assign(t, { playing: false, mood: "idle", ended: how === "done" });
  if (how === "missing" || how === "failed") {
    noVoice();
    if (t.step === "listen") t.step = "read"; // without a voice there is only the text
  }
  if (how === "done") {
    store.lang().stories[t.story.id] = { ...store.lang().stories[t.story.id], heard: Date.now() };
    store.save();
  }
  render();
}

function quietStory() {
  const t = telling;
  t.speech = null;
  t.going = false;
  t.asking?.abort();
  voice.cancelListening();
  voice.stopSpeaking();
  Object.assign(t, { playing: false, mood: "idle", partial: "" });
}

function toStep(step) {
  quietStory();
  Object.assign(telling, { step, problem: "", help: null });
  render(); // the buttons at the top depend on the step
  if (step !== "tell") return playStory(0);
  if (!canListen()) $("#typed")?.focus();
}

/** Takes down one piece of the story after the other, until the learner stops or says nothing more. */
function listenOn() {
  const t = telling;
  const mine = () => telling === t && t.step === "tell";
  sounds.hush();
  t.asking?.abort();
  Object.assign(t, { going: true, partial: "", problem: "" });
  voice.listen(store.state.current, Math.max(store.state.pause, 2200), {
    onListening: () => {
      if (!mine()) return;
      t.mood = "listening";
      refreshStory();
    },
    onPartial: (text) => {
      if (!mine() || !text || !$("#live")) return;
      t.partial = text;
      $("#live").textContent = text;
      $("#live").classList.add("words");
    },
    onHeard: (text) => {
      if (!mine()) return;
      addTold(text);
      if (t.going) return listenOn();
      t.mood = "idle";
      refreshStory();
    },
    onError: (message, problem) => {
      if (!mine()) return;
      const stuck = t.going && problem === "no-speech";
      t.going = false;
      t.mood = "idle";
      refreshStory();
      if (stuck) helpStory();
      else if (problem !== "no-speech") toast(message);
    },
  });
}

/** Keeps a piece of the story, and has it checked while the learner goes on. */
function addTold(text) {
  const t = telling;
  touch(t.clock);
  const piece = { text, fix: null };
  t.said.push(piece);
  t.help = null;
  t.checks.push(checkTold({ ...request(t.abort.signal), level: t.story.level, story: t.story, said: text }).then((fix) => {
    piece.fix = fix;
    if (!fix && units(text, store.state.current).length >= 3) earn("sentence");
  }, (error) => {
    if (error.name === "AbortError") return;
    console.warn("No correction:", error);
    t.unchecked = true;
  }));
}

/** Orby asks what happened next. */
async function helpStory() {
  const t = telling;
  voice.cancelListening();
  voice.stopSpeaking();
  t.asking?.abort();
  const asking = (t.asking = new AbortController());
  Object.assign(t, { going: false, mood: "thinking", problem: "" });
  refreshStory();
  const mine = () => telling === t && t.asking === asking && !asking.signal.aborted;
  try {
    const help = await helpTelling({ ...request(asking.signal), level: t.story.level, story: t.story, told: t.said.map((x) => x.text) });
    if (!mine()) return;
    Object.assign(t, { help, mood: "talking", face: "curious" });
    refreshStory();
    await hear(help.question);
    if (!mine() || t.mood !== "talking") return;
    t.mood = "idle";
    refreshStory();
  } catch (error) {
    if (!mine()) return;
    Object.assign(t, { mood: "idle", face: "broken", problem: wentWrong(error) });
    refreshStory();
  }
}

function finishTelling() {
  const t = telling;
  if (!t.said.length) return;
  quietStory();
  Object.assign(t, { step: "after", result: null, error: "" });
  if (!t.kept) {
    t.kept = true;
    keep({ at: t.startedAt, minutes: touch(t.clock), title: tr`Story: ${t.story.english}`, kind: "story" });
  }
  render();
  weighStory();
}

/** Has the whole telling read again. */
async function weighStory() {
  const t = telling;
  t.error = "";
  t.result = null;
  render();
  try {
    await Promise.all(t.checks);
    const result = await weighTold({ ...request(t.abort.signal), level: t.story.level, story: t.story, told: t.said.map((x) => x.text) });
    if (telling !== t) return;
    t.result = result;
    t.enough = result.told.filter(Boolean).length >= ENOUGH;
    if (t.enough) {
      const kept = store.lang().stories[t.story.id];
      if (!kept?.told) earn("story");
      store.lang().stories[t.story.id] = { ...kept, told: Date.now() };
      store.save();
      signal("done");
    }
  } catch (error) {
    if (telling !== t || error.name === "AbortError") return;
    t.error = wentWrong(error);
  }
  if (view === "story") render();
}

function leaveStory() {
  if (!telling) return;
  const t = telling;
  quietStory();
  telling = null;
  t.abort.abort();
  if (!t.kept) keep({ at: t.startedAt, minutes: touch(t.clock), title: tr`Story: ${t.story.english}`, kind: "left", finished: false });
}

// ---- Practice --------------------------------------------------------------

function startPractice(mistake) {
  leavePractice();
  drill = { ...newDrill(mistake, store.state.current), mood: "idle", face: "calm", partial: "", problem: "", error: "", said: "", abort: new AbortController(), clock: newClock(), startedAt: Date.now() };
  go("practise");
  moreExercises();
}

function leavePractice() {
  if (!drill) return;
  const d = drill;
  drill = null;
  d.abort.abort();
  if (d.at && !d.grade) keep({ at: d.startedAt, minutes: touch(d.clock), title: tr`Practice of a mistake`, kind: "left", finished: false });
  voice.cancelListening();
  voice.stopSpeaking();
}

function refreshPractice() {
  if (view !== "practise") return;
  const restore = keepTyping("exercise");
  setStage($("#stage"), drill.mood, drill.face);
  $("#drill").innerHTML = practising();
  restore();
}

const wentWrong = (error) => {
  if (!(error instanceof TutorError)) console.error(error);
  return error instanceof TutorError ? error.message : tr`Something went wrong. Try again.`;
};

/** Has the new sentences written while the learner is at the first. */
async function moreExercises() {
  const d = drill;
  const waiting = () => !d.items[d.at];
  d.error = "";
  if (waiting()) Object.assign(d, { mood: "thinking", face: "calm" });
  refreshPractice();
  try {
    const exercises = await writeExercises({ ...request(d.abort.signal), profile: store.lang(), mistake: d.mistake });
    if (drill !== d) return;
    if (!addExercises(d, exercises, store.state.current)) d.error = tr`The model wrote too few usable sentences.`;
  } catch (error) {
    if (drill !== d || error.name === "AbortError") return;
    d.error = wentWrong(error);
  }
  if (waiting()) Object.assign(d, { mood: "idle", face: d.error ? "broken" : "calm" });
  refreshPractice();
}

/** Records one answer for an exercise `d`, as long as it is `mine()`, and passes it to `use`. */
function listenInto(d, mine, refresh, use) {
  sounds.hush();
  Object.assign(d, { partial: "", problem: "", said: "", recording: null, unsure: false });
  voice.listen(store.state.current, store.state.pause, {
    onListening: () => {
      if (!mine()) return;
      d.mood = "listening";
      refresh();
    },
    onPartial: (text) => {
      if (!mine()) return;
      d.partial = text;
      if (text && $("#live")) $("#live").textContent = text;
    },
    expecting: true,
    onHeard: (text, recording) => {
      if (!mine()) return;
      d.recording = recording;
      use(text);
    },
    onError: (message) => {
      if (!mine()) return;
      d.mood = "idle";
      refresh();
      toast(message);
    },
  });
}

/** Lets `judge` ask the recognizer whether a spoken answer can be the expected one. */
const askAbout = ({ recording, abort }) =>
  recording && ((expected) => matchAnswer(store.state.current, recording, expected, abort.signal).catch((error) => {
    if (error.name === "AbortError") throw error;
    console.warn(error);
    return "no";
  }));

/** Asks for an unclear answer again, once for each exercise. Returns false if it must be judged now. */
function askAgain(d, { unsure }) {
  if (!unsure || d.askedAgain) return false;
  Object.assign(d, { askedAgain: true, mood: "idle", face: "curious", said: "", problem: "" });
  d.unsure = true;
  return true;
}
const unsureNote = () => tr`I am not sure what I heard. Say it once more. This does not count as a mistake.`;

/** Marks the words of a phrase that were understood. A word on its own gets a second look. */
async function understood(d, wanted, text) {
  const units = compare(wanted, text, store.state.current);
  if (units.every((u) => u.heard) || (await askAbout(d)?.(wanted)) !== "yes") return units;
  return units.map((u) => ({ ...u, heard: true }));
}

function sayExercise() {
  const d = drill;
  if (voice.isListening()) return voice.finishListening();
  if (d.mood !== "idle" || d.verdict || !d.items[d.at]) return;
  listenInto(d, () => drill === d, refreshPractice, checkExercise);
}

async function checkExercise(said) {
  const d = drill;
  touch(d.clock);
  Object.assign(d, { said, problem: "", mood: "thinking", face: "calm" });
  refreshPractice();
  try {
    const result = await judge({ ...request(d.abort.signal), exercise: d.items[d.at], said, match: askAbout(d) });
    if (drill !== d) return;
    if (askAgain(d, result)) return refreshPractice();
    setVerdict(d, result);
    Object.assign(d, { mood: "idle", face: result.right ? "happy" : "wink" });
    refreshPractice();
    $("#next")?.focus();
    await signal(result.right ? "right" : "wrong");
    if (!result.right && drill === d && d.verdict === result) hear(result.better);
  } catch (error) {
    if (drill !== d || error.name === "AbortError") return;
    Object.assign(d, { mood: "idle", face: "broken", problem: wentWrong(error) });
    refreshPractice();
  }
}

function goOn() {
  const d = drill;
  voice.stopSpeaking();
  sounds.hush();
  nextExercise(d);
  Object.assign(d, { said: "", face: "calm", recording: null, unsure: false, askedAgain: false });
  if (isOver(d)) {
    const p = store.lang();
    const { current: id } = store.state;
    d.passed = isPassed(d);
    d.grade = store.gradeMistake(p, d.mistake, d.passed, id);
    keep({ at: d.startedAt, minutes: touch(d.clock), title: tr`Practice of a mistake`, kind: "mistake" });
    d.face = d.passed ? "proud" : "wink";
    if (d.passed) {
      signal("done");
      if (d.grade.counted) earn("practice");
    }
  } else if (!d.items[d.at]) {
    // The rest is still being written, or could not be.
    Object.assign(d, d.error ? { face: "broken" } : { mood: "thinking" });
  }
  refreshPractice();
}

async function hear(text) {
  const { current: id, voices, rate } = store.state;
  if ((await voice.speak(text, id, { rate, voiceName: voices[id] })) === "missing") noVoice();
}

// ---- Lessons and the level test ------------------------------------------------

const newQuiz = (kind, more) => ({ kind, from: "lessons", mood: "idle", face: "calm", partial: "", problem: "", said: "", error: "", units: null, abort: new AbortController(), clock: newClock(), startedAt: Date.now(), ...more });

/** Keeps what was done, for the minutes, the streak and the plan. */
function keep({ at, minutes, title, kind, finished = true, lesson, ticks = finished }, p = store.lang()) {
  const session = { at, minutes, title, summary: "", kind, finished };
  p.sessions.push(session);
  if (ticks) tick(todaysPlan(p), kind, { lesson });
  rewardDay();
  store.save();
  return session;
}

/** The phrases of a lesson, which the model writes once for each lesson on a topic. */
async function phrasesOf(lesson, signal) {
  const p = store.lang();
  if (lesson.phrases) return phrasesIn(lesson, store.state.current);
  const kept = p.lessons[lesson.id]?.phrases;
  if (kept) return kept;
  const phrases = usable(await writePhrases({ ...request(signal), profile: store.learner(p), lesson }), store.state.current);
  if (!phrases) throw new TutorError(tr`The model wrote too few usable phrases.`);
  p.lessons[lesson.id] = { ...p.lessons[lesson.id], phrases };
  store.save();
  return phrases;
}

async function startLesson(id) {
  leaveQuiz();
  const lesson = findLesson(id, store.state.topics);
  const from = view === "home" ? "home" : "lessons";
  chosen = id;
  const q = (quiz = newQuiz("lesson", { lesson, from }));
  const written = !lesson.phrases && !store.lang().lessons[id]?.phrases;
  if (written) q.mood = "thinking";
  go("quiz");
  try {
    q.phrases = (await phrasesOf(lesson, q.abort.signal)).filter((x) => !store.isReported(store.lang(), x.answer));
    if (quiz !== q) return;
    q.run = newRun(q.phrases, earlierPhrases(store.lang(), store.state.current, id));
    q.clock = newClock();
    q.mood = "idle";
    refreshQuiz();
    hear(step(q.run).phrase.answer);
  } catch (error) {
    if (quiz !== q || error.name === "AbortError") return;
    Object.assign(q, { mood: "idle", face: "broken", error: wentWrong(error) });
    refreshQuiz();
  }
}

function startTest() {
  leaveQuiz();
  welcome.level = null;
  quiz = newQuiz("test", { test: newTest(store.state.current), from: view === "lessons" ? "lessons" : "home" });
  go("quiz");
}

function leaveQuiz() {
  if (!quiz) return;
  const q = quiz;
  quiz = null;
  q.abort.abort();
  voice.cancelListening();
  voice.stopSpeaking();
  // What was not finished still took its time.
  if (!q.recorded && (q.run?.at || q.test?.asked)) keep({ at: q.startedAt, minutes: touch(q.clock), title: q.lesson?.title ?? tr`Level test`, kind: "left", finished: false });
}

function refreshQuiz() {
  if (view !== "quiz") return;
  const restore = keepTyping("exercise");
  setStage($("#stage"), quiz.mood, quiz.face);
  $("#quiz").innerHTML = quiz.kind === "test" ? testing() : learning();
  restore();
}

function sayQuiz() {
  const q = quiz;
  const now = q.run && step(q.run);
  if (voice.isListening()) return voice.finishListening();
  if (q.mood !== "idle" || q.run?.verdict || (q.kind === "test" ? q.test.result : !now)) return;
  q.units = null;
  q.typed = false;
  listenInto(q, () => quiz === q, refreshQuiz, async (text) => {
    if (now?.kind !== "learn") return checkQuiz(text);
    touch(q.clock);
    const units = await understood(q, now.phrase.answer, text).catch(() => null);
    if (!units || quiz !== q || step(q.run) !== now) return;
    q.units = units;
    const all = q.units.every((u) => u.heard);
    Object.assign(q, { mood: "idle", face: all ? "happy" : "wink" });
    refreshQuiz();
    signal(all ? "right" : "wrong");
  });
}

async function checkQuiz(said) {
  const q = quiz;
  const { run, test } = q;
  touch(q.clock);
  Object.assign(q, { said, problem: "", mood: "thinking", face: "calm" });
  refreshQuiz();
  try {
    const phrase = test ? question(test) : step(run).phrase;
    const result = await judge({ ...request(q.abort.signal), exercise: phrase, said, match: askAbout(q) });
    if (quiz !== q) return;
    if (askAgain(q, result)) return refreshQuiz();
    if (test) q.askedAgain = false;
    if (test) return graded(result.right);
    // Not sure for the second time: the answer is shown, and the learner says whether it was right.
    const how = result.unsure ? shown(run) : answered(run, { ...result, said });
    if (how === "right") earn(run.tries ? "retry" : "right");
    if (how === "try") q.said = "";
    Object.assign(q, { mood: "idle", face: how === "right" ? "happy" : how === "try" ? "curious" : "wink" });
    if ($("#exercise")) $("#exercise").value = "";
    refreshQuiz();
    if (how === "try") focusAnswer();
    else $("#next")?.focus();
    await signal(how === "right" ? "right" : "wrong");
    if (how === "shown" && quiz === q && run.verdict) hear(run.verdict.better);
  } catch (error) {
    if (quiz !== q || error.name === "AbortError") return;
    Object.assign(q, { mood: "idle", face: "broken", problem: wentWrong(error) });
    refreshQuiz();
  }
}

/** Puts the cursor in the box for those who type. Otherwise the space bar must reach the microphone. */
function focusAnswer() {
  if (quiz.typed || !canListen()) $("#exercise")?.focus({ preventScroll: true });
}

/** Goes on with the test. It does not say what was right, so that nobody loses heart. */
function graded(right) {
  const q = quiz;
  gradeTest(q.test, right);
  Object.assign(q, { mood: "idle", face: "calm", said: "", problem: "" });
  if ($("#exercise")) $("#exercise").value = "";
  if (q.test.result) {
    q.face = "proud";
    q.recorded = true;
    keep({ at: q.startedAt, minutes: touch(q.clock), title: tr`Level test`, kind: "test" });
    signal("done");
  }
  refreshQuiz();
  if (q.test.result) $("#next").focus();
  else focusAnswer();
}

function pass() {
  const q = quiz;
  if (q.mood === "thinking") return;
  voice.cancelListening();
  touch(q.clock);
  q.mood = "idle";
  if (q.test) return graded(false);
  const { hint } = q.run;
  q.said = hint?.said ?? "";
  shown(q.run, hint ?? undefined);
  refreshQuiz();
  $("#next")?.focus();
  hear(q.run.verdict.better);
}

function quizOn() {
  const q = quiz;
  voice.cancelListening();
  voice.stopSpeaking();
  sounds.hush();
  touch(q.clock);
  advance(q.run);
  showStep();
}

/** Begins the step of the lesson that is next now, or ends the phrases. */
function showStep() {
  const q = quiz;
  Object.assign(q, { mood: "idle", face: "calm", said: "", problem: "", units: null, recording: null, unsure: false, askedAgain: false });
  if ($("#exercise")) $("#exercise").value = "";
  const now = step(q.run);
  if (!now) {
    const p = store.lang();
    if (!p.lessons[q.lesson.id]?.learned) earn("learned");
    p.lessons[q.lesson.id] = { ...p.lessons[q.lesson.id], learned: Date.now() };
    store.addPhrases(p, q.phrases);
    q.recorded = true;
    q.face = "proud";
    keep({ at: q.startedAt, minutes: touch(q.clock), title: tr`${tr(q.lesson.title)}: phrases`, kind: "learn", lesson: q.lesson.id });
    signal("done");
  }
  refreshQuiz();
  if (!now) return $("#next").focus();
  if (now.kind === "learn") hear(now.phrase.answer);
  else focusAnswer();
}

/** The second half of a lesson: a situation that calls for its phrases. */
async function useLesson(id) {
  leaveQuiz();
  const lesson = findLesson(id, store.state.topics);
  chosen = id;
  const phrases = (await phrasesOf(lesson)).map((x) => x.answer).filter((answer) => !store.isReported(store.lang(), answer));
  startTalk({ id: "lesson", lesson: id, title: lesson.title, goal: lesson.goal, shownGoal: goalText(lesson), role: lesson.role, level: lesson.level, phrases });
}

/** Marks a lesson as finished, and says what that opened. */
function finishLesson(id, p = store.lang()) {
  const { topics } = store.state;
  const locked = allLessons(topics).filter((l) => lessonState(p, l) === "locked");
  p.lessons[id] = { ...p.lessons[id], done: Date.now() };
  chosen = null;
  return locked.filter((l) => lessonState(p, l) === "open").map((l) => (l.topic ? `${tr(l.title)} (${l.level})` : tr(l.title)));
}

function startPlanned(i) {
  const item = todaysPlan().items[i];
  const due = store.dueMistakes(store.lang());
  const begin = {
    cards: () => actions.go("review"),
    mistake: () => (due.length ? startPractice(due.find((m) => m.pattern === item.pattern) ?? due[0]) : actions.go("progress")),
    learn: () => startLesson(item.lesson),
    use: () => (store.lang().lessons[item.lesson]?.learned ? useLesson(item.lesson) : startLesson(item.lesson)),
    talk: () => startTalk({ ...SCENES[0], topic: item.topic }),
  };
  begin[item.kind]();
}

/** Takes the next card in hand. `verdict` is null until it was answered: { right, better, why }. */
const takeCard = (card) => ({ card, verdict: null, turned: false, mood: "idle", face: "curious", partial: "", problem: "", said: "", units: null, abort: new AbortController() });

function refreshReview() {
  if (view !== "review" || !review) return;
  const restore = keepTyping("exercise");
  setStage($("#stage"), review.mood, review.face);
  // The other side is only written once it may be seen.
  if (review.verdict) $("#back").innerHTML = cardBack();
  $("#card").classList.toggle("turned", review.turned);
  $("#front").inert = review.turned;
  $("#back").inert = !review.turned;
  $("#answer").innerHTML = cardControls();
  restore();
}

/** Listens to the answer. Once the card has turned over, it can be repeated without counting. */
function sayCard() {
  const r = review;
  if (voice.isListening()) return voice.finishListening();
  if (!r || r.mood !== "idle") return;
  voice.stopSpeaking();
  if (!r.verdict) return listenInto(r, () => review === r, refreshReview, checkCard);
  const { said } = r;
  r.units = null;
  listenInto(r, () => review === r, refreshReview, async (text) => {
    const units = await understood(r, r.card.front, text).catch(() => null);
    if (!units || review !== r) return;
    r.units = units;
    const all = r.units.every((u) => u.heard);
    Object.assign(r, { mood: "idle", face: all ? "happy" : "wink" });
    refreshReview();
    signal(all ? "right" : "wrong");
  });
  r.said = said;
}

async function checkCard(said) {
  const r = review;
  Object.assign(r, { said, problem: "", mood: "thinking", face: "calm" });
  refreshReview();
  try {
    const { front, back: english, pinyin } = r.card;
    const verdict = await judge({ ...request(r.abort.signal), exercise: { english, answer: front, pinyin }, said, match: askAbout(r) });
    if (review !== r) return;
    if (askAgain(r, verdict)) return refreshReview();
    turnCard(verdict);
  } catch (error) {
    if (review !== r || error.name === "AbortError") return;
    Object.assign(r, { mood: "idle", face: "broken", problem: wentWrong(error) });
    refreshReview();
  }
}

/** Grades the card in hand and turns it over. */
async function turnCard(verdict) {
  const r = review;
  const { streak, due } = r.card;
  Object.assign(r, { verdict, before: { streak, due }, turned: true, mood: "idle", face: verdict.right ? "happy" : "wink" });
  grade(verdict.right);
  refreshReview();
  if (verdict.right) $("#next").focus();
  await signal(verdict.right ? "right" : "wrong");
  if (review === r && r.mood === "idle") hear(r.card.front);
}

function grade(knew) {
  reviewing ??= { at: Date.now(), clock: newClock(), count: 0 };
  touch(reviewing.clock);
  store.gradeCard(review.card, knew);
  if (knew) {
    reviewing.count += 1;
    earn("right");
    tick(todaysPlan(), "cards");
  }
  store.save();
}

function dropCard() {
  if (!review) return;
  review.abort.abort();
  review = null;
  voice.cancelListening();
  voice.stopSpeaking();
}

/** Records a review when it ends, or when it is left. */
function closeReview() {
  if (!store.dueCards(store.lang()).length) for (const item of store.lang().plan?.items ?? []) if (item.kind === "cards") item.done = true;
  if (!reviewing?.count) return (reviewing = null);
  const { at, clock, count } = reviewing;
  reviewing = null;
  const finished = !store.dueCards(store.lang()).length || !todaysPlan().items.some((x) => x.kind === "cards" && !x.done);
  keep({ at, minutes: touch(clock), title: count === 1 ? tr`1 card` : tr`${count} cards`, kind: "review", finished });
}

/** Sets where the lessons start, and at first how the tutor speaks as well. */
function setStart(level) {
  const p = store.lang();
  p.lessonLevel = level;
  p.level ??= level;
  store.state.welcomed = true;
  chosen = null;
  Object.assign(welcome, { at: 0, level: null, again: false });
  planAgain();
  store.save();
}

// ---- Setup -----------------------------------------------------------------

async function checkSetup() {
  setup = { state: "checking" };
  go("setup");
  let state;
  try {
    ({ state, voices: ownVoices, hearing: ownHearing } = await status(store.state.model));
    for (let tries = 0; state === "stopped" && tries < 20; tries++) {
      setup = { state };
      render();
      await new Promise((resolve) => setTimeout(resolve, 1000));
      ({ state, voices: ownVoices, hearing: ownHearing } = await status(store.state.model));
    }
  } catch (error) {
    console.error(error);
    return showSetup("missing", tr`Orbish is no longer running. Close this window and start it again.`);
  }
  if (state === "stopped") return showSetup("missing", tr`Ollama did not start. Open it from the Start menu, then try again.`);
  if (state !== "ready") return showSetup(state);
  voice.useOwnVoices(ownVoices === "ready");
  voice.useOwnHearing(ownHearing);
  if (ownVoices === "missing" && !skipVoices) return showSetup("no-voices");
  prepareSpeech();
  go("home");
  tellRecovered();
  warm(store.state.model).then(checkEngine, (error) => toast(error.message));
}

/** Says once that a conversation was kept although Orbish was closed. */
function tellRecovered() {
  if (recovered) toast(tr`Orbish was closed during a conversation. It was kept, and its recap is waiting.`);
  recovered = false;
}

const prepareVoice = () => voice.prepareVoice(store.state.current, store.state.voices[store.state.current]);

function prepareSpeech() {
  prepareVoice();
  voice.prepareListening(store.state.current);
}

function showSetup(state, error) {
  setup = { state, error };
  render();
}

/** Shows a download's progress, and returns to `state` if it fails. */
async function showDownload(state, download) {
  setup = { state: "downloading" };
  go("setup");
  try {
    await download((done, total) => {
      if (!total) return;
      $("#progress").value = (done / total) * 100;
      $("#amount").textContent = amount(done, total);
    });
  } catch (error) {
    return showSetup(state, error.message);
  }
  checkSetup();
}

/** Rewards a sentence that was said again, the first time all of it was understood. */
function rewardOnce(place, all) {
  if (!all || place.rewarded) return;
  place.rewarded = true;
  earn("sentence");
}

/** Plays the learner's own voice. */
function playMine(recording) {
  if (!recording || voice.isListening()) return;
  sounds.hush();
  voice.playRecording(recording);
}

function refreshShop() {
  if (view !== "shop") return;
  dressUp(trying);
  const focused = document.activeElement?.dataset.arg;
  const { scrollTop } = $(".goods");
  render();
  $(".goods").scrollTop = scrollTop;
  if (focused) $(`.items [data-arg="${focused}"]`)?.focus({ preventScroll: true });
}

// ---- Actions ---------------------------------------------------------------

const actions = {
  go: (id) => {
    encounter?.abort.abort();
    leavePractice();
    leaveQuiz();
    leaveStory();
    dropCard();
    closeReview();
    if (id !== "home") welcome.again = false;
    if (view === "shop") {
      trying = null;
      dressUp();
    }
    eraseArmed = false;
    changing = null;
    go(id);
    if (id === "settings") {
      checkEngine();
      showCopies();
    }
  },
  language: (id) => {
    voice.stopSpeaking();
    dropCard();
    closeReview();
    chosen = null;
    pickedStory = null;
    welcome.level = null;
    store.state.current = id;
    store.save();
    prepareSpeech();
    eraseArmed = false;
    render();
  },
  pick,
  step: stepOffer,
  talk: (id) => startTalk(SCENES.find((s) => s.id === id)),
  listening: () => startTalk(SCENES[0], true),
  surprise: () => surprise(),
  another: () => surprise(encounter.wish),
  meetAgain: (i) => surprise({ person: store.lang().people[i] }),
  forgetPerson: (i) => {
    store.lang().people.splice(i, 1);
    store.save();
    render();
  },
  story: startStory,
  storyStep: toStep,
  storyPlay: () => {
    if (!telling.playing) return playStory(telling.ended ? 0 : telling.at);
    quietStory();
    refreshStory();
  },
  storyBack: () => playStory(Math.max(0, telling.at - 1)),
  storySlow: () => {
    telling.slow = !telling.slow;
    playStory(telling.ended ? 0 : telling.at);
  },
  storyLine: (i) => playStory(Number(i)),
  tellStory: () => {
    if (!voice.isListening()) return listenOn();
    telling.going = false;
    voice.finishListening();
  },
  helpStory,
  typeStory: () => {
    telling.typing = true;
    refreshStory();
    $("#typed")?.focus();
  },
  storyTold: () => {
    // What is being said now still belongs to the story.
    const text = voice.isListening() && telling.partial;
    if (text) addTold(text);
    finishTelling();
  },
  weighStory,
  tellAgain: () => {
    Object.assign(telling, { said: [], checks: [], unchecked: false, face: "happy" });
    toStep("tell");
  },
  hearTold: (i) => hear(telling.said[i].fix.better),
  keepWord: (i) => {
    const { keeping } = telling;
    if (!keeping.delete(Number(i))) keeping.add(Number(i));
    $(`[data-do="keepWord"][data-arg="${i}"]`).setAttribute("aria-pressed", keeping.has(Number(i)));
    $("#next").textContent = keepText();
  },
  keepWords: () => {
    const { story, keeping } = telling;
    store.addWords(store.lang(), story.words.filter((_, i) => keeping.has(i)));
    store.save();
    if (keeping.size) toast(keeping.size === 1 ? tr`1 card returns tomorrow in Review.` : tr`${keeping.size} cards return tomorrow in Review.`);
    pickedStory = null;
    actions.go("stories");
  },
  planned: startPlanned,
  lesson: startLesson,
  useLesson,
  levelTest: startTest,
  sayQuiz,
  quizOn,
  pass,
  hearPhrase: () => hear(quiz.run.verdict?.better ?? step(quiz.run).phrase.answer),
  pickLesson: (id) => {
    chosen = id;
    for (const node of app.querySelectorAll(".node")) node.setAttribute("aria-pressed", node.dataset.arg === id);
    $("#lesson").innerHTML = lessonPanel();
  },
  acceptLevel: () => {
    const { from, test } = quiz;
    const level = welcome.level ?? test.result;
    leaveQuiz();
    setStart(level);
    go(from);
  },
  startAt: (id) => {
    welcome.level = id;
    if (view === "quiz") return refreshQuiz();
    render();
    $(`[data-do="startAt"][data-arg="${id}"]`).focus();
  },
  topic: (id) => {
    const { topics } = store.state;
    if (topics.includes(id)) topics.splice(topics.indexOf(id), 1);
    else if (topics.length < MOST_TOPICS) topics.push(id);
    else return toast(tr`Choose up to ${MOST_TOPICS}. Take one away first.`);
    store.save();
    $(`[data-do="topic"][data-arg="${id}"]`).setAttribute("aria-pressed", topics.includes(id));
  },
  minutes: (m) => {
    store.state.minutes = Number(m);
    store.save();
    for (const button of app.querySelectorAll('[data-do="minutes"]')) button.setAttribute("aria-pressed", button.dataset.arg === m);
  },
  welcomeAgain: () => {
    welcome = { at: 1, level: null, again: true };
    go("welcome");
  },
  welcomeBack: () => {
    welcome.at -= 1;
    render();
  },
  welcomeOn: () => {
    if ((!store.state.welcomed || welcome.again) && welcome.at < WELCOME.length - 1) {
      welcome.at += 1;
      return render();
    }
    const p = store.lang();
    setStart(welcome.level ?? p.lessonLevel ?? p.level);
    go("home");
  },
  practise: (which) => {
    const due = store.dueMistakes(store.lang());
    startPractice((which && due.find((m) => m.pattern !== drill.mistake.pattern)) || due[0]);
  },
  practiseThis: (i) => startPractice(store.lang().mistakes[i]),
  practiseAgain: () => startPractice(drill.mistake),
  moreExercises,
  sayExercise,
  hearExercise: () => hear(drill.verdict.better),
  repeatExercise: () => {
    voice.stopSpeaking();
    Object.assign(drill, { verdict: null, said: "", face: "calm" });
    refreshPractice();
    if (canListen()) sayExercise();
  },
  nextExercise: goOn,
  useIt: () => {
    const { pattern } = drill.mistake;
    leavePractice();
    surprise({ practise: pattern });
  },
  meet: () => startTalk(encounter.scene),
  leave: closeTalk,
  finishRecap: () => finishRecap(view === "recap" ? recap.entry : store.lang().unwritten[0]),
  retry: () => (awaitingTutor() ? tutorAnswers() : undefined),
  mic: () => {
    if (voice.isListening()) return voice.finishListening();
    listenForAnswer();
  },
  hint: () => {
    talk.showHint = !talk.showHint;
    refreshTalk();
    if (talk.showHint && !voice.isListening()) say(talk.lines.at(-1).hint.text);
  },
  translations: () => {
    store.state.translations = !store.state.translations;
    store.save();
    render();
  },
  typing: () => {
    talk.typing = true;
    refreshTalk();
    $("#typed")?.focus();
  },
  history: () => {
    talk.history = !talk.history;
    talk.follow = true;
    refreshTalk();
  },
  hide: () => {
    talk.hide = !textIsHidden();
    if (talk.hide) talk.lines.forEach((x) => (x.shown = false));
    refreshTalk();
  },
  reveal: (i) => {
    talk.lines[i].shown = true;
    refreshTalk();
  },
  repeat: (i) => {
    if (voice.isListening()) return;
    const item = talk.lines[i];
    talk.follow = false;
    record((heard, recording) => {
      item.repeat = { units: compare(item.text, heard, store.state.current), recording };
      const all = item.repeat.units.every((u) => u.heard);
      talk.face = all ? "proud" : "wink";
      refreshTalk();
      signal(all ? "right" : "wrong");
      rewardOnce(item, all);
    });
  },
  hearMe: (i) => playMine(talk.lines[i].recording),
  hearTry: (i) => playMine((talk.lines[i].repeat ?? talk.lines[i].fix).recording),
  hearMyAnswer: () => playMine((view === "review" ? review : view === "quiz" ? quiz : drill).recording),
  tryOn: (id) => {
    const item = find(id);
    trying = item;
    if (owns(item)) {
      wear(item);
      store.save();
    }
    refreshShop();
  },
  buy: () => {
    if (!buy(trying)) return;
    signal("done");
    refreshShop();
  },
  replay: (i) => sayOlder(talk.lines[i].text),
  slow: (i) => sayOlder(talk.lines[i].text, 0.6),
  hearFix: (i) => sayOlder(talk.lines[i].fix.better),
  openFix: (i) => {
    talk.lines[i].fix.open = true;
    refreshTalk();
    sayOlder(talk.lines[i].fix.better);
  },
  tryFix: (i) => {
    if (voice.isListening()) return;
    const { fix } = talk.lines[i];
    talk.follow = false;
    record((heard, recording) => {
      fix.tones = null;
      fix.open = true;
      fix.recording = recording;
      if (recording && store.state.current === "zh") findTones(fix, recording, fix.better);
      fix.result = compare(fix.better, heard, store.state.current);
      talk.face = fix.result.every((u) => u.heard) ? "proud" : "wink";
      refreshTalk();
      signal(fix.result.every((u) => u.heard) ? "right" : "wrong");
      rewardOnce(fix, fix.result.every((u) => u.heard));
    });
  },
  tones: (i) => {
    const mine = talk.lines[i];
    talk.follow = false;
    findTones(mine, mine.recording, mine.text);
  },
  sayCard,
  hearCard: () => hear(review.card.front),
  giveUpCard: () => {
    if (review.mood === "thinking") return;
    voice.cancelListening();
    review.said = "";
    turnCard({ right: false, better: review.card.front, why: "" });
  },
  misheard: () => {
    Object.assign(review.card, review.before);
    review.verdict = { right: true, better: review.card.front, why: "" };
    review.said = "";
    review.face = "happy";
    grade(true);
    refreshReview();
    $("#next").focus();
  },
  misheardQuiz: () => {
    const q = quiz;
    voice.stopSpeaking();
    misheard(q.run);
    earn("right");
    Object.assign(q, { said: "", face: "happy" });
    refreshQuiz();
    $("#next").focus();
  },
  /** Sets the phrase on the screen aside, and goes on with the next. */
  reportPhrase: () => {
    const p = store.lang();
    voice.cancelListening();
    voice.stopSpeaking();
    toast(tr`Reported and set aside. Settings has the list, and can put it back.`);
    if (view === "review") {
      Object.assign(review.card, review.before); // its answer says nothing about the learner
      store.report(p, review.card);
      store.save();
      return actions.nextCard();
    }
    const { phrase } = step(quiz.run);
    store.report(p, { front: phrase.answer, back: phrase.english, pinyin: phrase.pinyin });
    store.save();
    drop(quiz.run, phrase);
    quiz.phrases = quiz.phrases.filter((x) => x !== phrase);
    showStep();
  },
  putBack: (front) => {
    for (const p of Object.values(store.state.languages)) store.putBack(p, front);
    store.save();
    render();
  },
  copyReported: async () => {
    await navigator.clipboard.writeText(store.reportText());
    toast(tr`The reported phrases are copied.`);
  },
  nextCard: () => {
    dropCard();
    sounds.hush();
    if (!store.dueCards(store.lang()).length) {
      closeReview();
      signal("done");
    }
    render();
  },
  forget: (what) => {
    const [kind, i] = what.split(" ");
    forget(store.state.memory, kind, Number(i));
    changing = null;
    remembered();
  },
  changeFact: (i) => {
    changing = Number(i);
    $("#memory").innerHTML = memoryView();
    $("#fact").focus();
  },
  tryVoice: () => hear(current().hello),
  report: async () => {
    await checkEngine();
    const { model, voices, current: id } = store.state;
    const lines = [
      `Model: ${model}, ${!engine?.loaded ? "not loaded" : engine.layers ? `${engine.layers.join("/")} layers on the graphics card` : "loaded, placement unknown"}`,
      `Ollama: ${engine?.version ?? "no answer"}`,
      `Voice: ${voices[id] ?? voice.voiceNames(id)[0] ?? "none"} (${id})`,
      `Listening: ${voice.lastListening || "not used yet"}`,
      paceText() || "No reply measured yet.",
      `Window: ${navigator.userAgent}`,
      `Processor threads: ${navigator.hardwareConcurrency}`,
      ...(engine?.lines ?? []),
    ];
    await navigator.clipboard.writeText(lines.join("\n"));
    toast(tr`Report copied. It holds no conversations.`);
  },
  backup: () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([store.exportData()], { type: "application/json" }));
    link.download = `orbish-backup-${store.localDay()}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  },
  useCopy: (name) => restoreFrom(store.readCopy(name)),
  startAnew: async () => {
    try {
      if (await store.startAnew()) location.reload();
    } catch (error) {
      console.warn(error);
      toast(tr`The damaged file could not be set aside. Nothing was changed.`);
    }
  },
  checkSetup,
  download: () => showDownload("no-model", (onProgress) => downloadModel(store.state.model, onProgress)),
  downloadVoices: () => showDownload("no-voices", downloadVoices),
  downloadHearing: () => showDownload("no-hearing", (onProgress) => downloadHearing(store.state.current, onProgress)),
  skipVoices: () => {
    skipVoices = true;
    checkSetup();
  },
  erase: () => {
    if (!eraseArmed) {
      eraseArmed = true;
      return render();
    }
    eraseArmed = false;
    welcome = { at: 0, level: null, again: false };
    kept = [];
    store.erase().catch((error) => {
      console.warn(error);
      toast(tr`Your data is erased, but its copies could not be. They are in the folder copies, under AppData, Roaming, Orbish.`);
    });
    speakTongue();
    dressUp();
    go("home");
  },
};

const submits = {
  addFact: (data) => {
    addFact(store.state.memory, data.get("fact"));
    remembered();
    $('[data-submit="addFact"] input').focus();
  },
  changeFact: (data) => {
    change(store.state.memory, changing, data.get("fact"));
    changing = null;
    remembered();
  },
  told: (data) => {
    const text = data.get("typed").trim();
    if (!text) return;
    voice.cancelListening();
    telling.going = false;
    if (telling.mood === "listening") telling.mood = "idle";
    $("#typed").value = "";
    addTold(text);
    refreshStory();
  },
  card: (data) => {
    const text = data.get("exercise").trim();
    if (text && review.mood !== "thinking") checkCard(text);
  },
  quiz: (data) => {
    const text = data.get("exercise").trim();
    if (!text || quiz.mood === "thinking") return;
    voice.cancelListening();
    Object.assign(quiz, { typed: true, recording: null });
    checkQuiz(text);
  },
  fix: (data) => {
    const { fix } = talk.lines.findLast((x) => x.fix);
    const written = data.get("fixed").trim();
    if (!written) return;
    Object.assign(fix, { open: true, result: compare(fix.better, written, store.state.current) });
    const all = fix.result.every((u) => u.heard);
    talk.face = all ? "proud" : "wink";
    refreshTalk();
    signalLater(talk, all ? "right" : "wrong");
  },
  type: (data) => {
    const text = data.get("typed").trim();
    if (!text || talk.mood === "thinking") return;
    if (awaitingTutor()) return toast(tr`Press Try again first.`);
    voice.cancelListening();
    voice.stopSpeaking();
    $("#typed").value = "";
    answer(text);
  },
  heard: (data) => {
    const written = data.get("heard").trim();
    const item = talk.lines.at(-1);
    if (!written || !item?.ready) return;
    const { current: id } = store.state;
    const units = caught(item.text, item.pinyin, written, id);
    item.dictation = { written, units, inPinyin: id === "zh" && !/\p{Script=Han}/u.test(written) };
    item.shown = true;
    const all = units.every((u) => u.heard);
    if (talk.face !== "broken") talk.face = all ? "proud" : "wink";
    refreshTalk();
    signalLater(talk, all ? "right" : "wrong");
  },
  exercise: (data) => {
    const text = data.get("exercise").trim();
    if (!text || drill.mood === "thinking") return;
    voice.cancelListening();
    drill.recording = null;
    checkExercise(text);
  },
};

const changes = {
  backup: (_, box) => {
    if (box.files[0]) restoreFrom(box.files[0].text());
    box.value = "";
  },
  model: (v) => {
    store.state.model = v;
    checkSetup();
  },
  voice: (v) => {
    store.state.voices[store.state.current] = v;
    prepareVoice();
  },
  pause: (v) => (store.state.pause = Number(v)),
  rate: (v) => (store.state.rate = Number(v)),
  handsFree: (_, box) => (store.state.handsFree = box.checked),
  sounds: (_, box) => {
    store.state.sounds = box.checked;
    if (box.checked) signal("right");
  },
  motion: (_, box) => (store.state.motion = box.checked),
  lights: (_, box) => showLights((store.state.lights = box.checked)),
  level: (v) => (store.lang().level = v),
  lessonLevel: (v) => {
    setStart(v);
    render();
  },
  storyLevel: (v) => {
    store.lang().storyLevel = v;
    pickedStory = null;
    render();
  },
  goal: (v) => (store.lang().goal = v.trim()),
  tongue: (v) => {
    store.state.tongue = v;
    speakTongue();
    render();
    $("#tongue").focus();
  },
};

app.addEventListener("click", (event) => {
  const button = event.target.closest("[data-do]");
  if (button) actions[button.dataset.do](button.dataset.arg);
});
app.addEventListener("submit", (event) => {
  event.preventDefault();
  submits[event.target.dataset.submit](new FormData(event.target));
});
app.addEventListener("change", (event) => {
  const change = changes[event.target.dataset.change];
  if (!change) return;
  change(event.target.value, event.target);
  if (view !== "damaged") store.save(); // there, nothing has been loaded that could be saved
});

// The map and the row of situations are pulled along with the mouse, or turned with its wheel.
const SLIDES = ".field, .picks";
const START = 5; // pixels before a press becomes a pull
let pull = null; // { box, x, y, left, top, moved }

app.addEventListener("pointerdown", (event) => {
  const box = event.target.closest(SLIDES);
  if (!box || event.button || event.pointerType !== "mouse") return;
  pull = { box, x: event.clientX, y: event.clientY, left: box.scrollLeft, top: box.scrollTop, moved: false };
});
addEventListener("pointermove", (event) => {
  if (!pull) return;
  if (!(event.buttons & 1)) return letGo();
  const [x, y] = [event.clientX - pull.x, event.clientY - pull.y];
  if (!pull.moved && Math.hypot(x, y) < START) return;
  pull.moved = true;
  pull.box.classList.add("pulled");
  pull.box.scrollTo(pull.left - x, pull.top - y);
});
addEventListener("pointerup", letGo);
addEventListener("pointercancel", letGo);

function letGo() {
  const last = pull;
  pull = null;
  if (!last?.moved) return;
  last.box.classList.remove("pulled");
  // The click that follows belongs to the pull, not to the button below the mouse.
  const swallow = (event) => event.stopPropagation();
  addEventListener("click", swallow, { capture: true, once: true });
  setTimeout(() => removeEventListener("click", swallow, { capture: true }));
}

app.addEventListener("wheel", (event) => {
  const box = event.target.closest(SLIDES);
  if (!box || event.ctrlKey || box.scrollWidth <= box.clientWidth || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
  event.preventDefault();
  box.scrollLeft += event.deltaY;
}, { passive: false });

// Writing down what was said and speaking exclude each other.
app.addEventListener("focusin", (event) => {
  if (event.target.id !== "heard" || !voice.isListening()) return;
  voice.cancelListening();
  setMood("idle");
});

// The arrow keys go through the situations and the stories.
addEventListener("keydown", (event) => {
  const way = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!way || !["situations", "stories"].includes(view) || event.target.closest("input, textarea, select")) return;
  event.preventDefault();
  stepOffer(way);
});

// The arrow keys go from lesson to lesson.
addEventListener("keydown", (event) => {
  const way = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!way || view !== "lessons" || event.target.closest("select")) return;
  event.preventDefault();
  const nodes = [...app.querySelectorAll(".node")];
  const next = nodes[nodes.findIndex((n) => n.dataset.arg === chosen) + way];
  if (!next) return;
  actions.pickLesson(next.dataset.arg);
  next.focus({ preventScroll: true });
  showNode();
});

/** The space bar works the microphone, or the voice in a story, except while typing or on a button. */
addEventListener("keydown", (event) => {
  if (event.code !== "Space" || event.repeat || !["talk", "practise", "quiz", "review", "story"].includes(view)) return;
  const playing = view === "story" && ["listen", "read"].includes(telling.step); // there it is the button to play and pause
  if (!canListen() && !playing) return;
  if (event.target.closest("input, textarea, select, button")) return;
  event.preventDefault();
  if (view === "practise") sayExercise();
  else if (view === "quiz") sayQuiz();
  else if (view === "review") sayCard();
  else if (playing) actions.storyPlay();
  else if (view === "story") telling.step === "tell" && telling.mood !== "thinking" && actions.tellStory();
  else if (talk.mood !== "thinking") actions.mic();
});

voice.onVoices(() => view === "settings" && !app.contains(document.activeElement) && render());
store.whenSaveFails(() => toast(tr`Orbish could not save. Check that it is still running and the disk is not full.`));

store.load().then(() => {
  speakTongue();
  recoverTalks();
  dressUp();
  checkSetup();
}, (error) => {
  console.warn(error);
  damagedScreen();
});
