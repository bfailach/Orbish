// The rules of the lessons: which are open, how one is practised, and the level test.

import { COURSE, COURSE_LEVELS, phrasesIn, topicLesson } from "./course.js";
import { LEVELS } from "./languages.js";
import { sameWords } from "./compare.js";
import { isReported } from "./store.js";

const rank = (level) => Object.keys(LEVELS).indexOf(level);

// ---- The tree ------------------------------------------------------------------

// The places in a level, counted along the main path, from which topics branch off.
const BRANCHES = [1, 2, 4, 5, 6, 3];

/** All lessons in order. `after` is the lesson that a topic branches off from. */
export function allLessons(topics) {
  return COURSE_LEVELS.flatMap((level) => {
    const main = COURSE.filter((l) => l.level === level);
    return main.flatMap((lesson, place) => [
      { ...lesson, place },
      ...topics.filter((_, i) => BRANCHES[i] === place).map((topic) => ({ ...topicLesson(level, topic), place, after: lesson.id })),
    ]);
  });
}

export const findLesson = (id, topics) => allLessons(topics).find((l) => l.id === id) ?? fromId(id);

/** A lesson on a topic that is no longer chosen. */
function fromId(id) {
  const [, level, topic] = id.match(/^(..)-topic-(.+)$/) ?? [];
  return level && topicLesson(level, topic);
}

/** The level at which the lessons start. It is not the level of free talking. */
export const startLevel = (target) => target.lessonLevel ?? target.level ?? "A0";

const isDone = (target, id) => Boolean(target.lessons[id]?.done);

/**
 * "done", "open" or "locked". Everything below the learner's level is open, and so is the first
 * lesson of that level. From there on, each lesson opens the next.
 */
export function lessonState(target, lesson) {
  if (isDone(target, lesson.id)) return "done";
  const start = startLevel(target);
  if (rank(lesson.level) < rank(start)) return "open";
  if (lesson.after) return isDone(target, lesson.after) ? "open" : "locked";
  const at = COURSE.findIndex((l) => l.id === lesson.id);
  const first = at === 0 || (lesson.level === start && COURSE[at - 1].level !== start);
  return first || isDone(target, COURSE[at - 1].id) ? "open" : "locked";
}

/** The lesson that opens `lesson`, if it is locked. */
export function opener(lesson) {
  return COURSE.find((l) => l.id === lesson.after) ?? COURSE[COURSE.findIndex((l) => l.id === lesson.id) - 1];
}

/** What to learn next. The main path and the topics take turns, and what is below the level comes last. */
export function nextLesson(target, topics) {
  const open = allLessons(topics).filter((l) => lessonState(target, l) === "open");
  const fitting = open.filter((l) => rank(l.level) >= rank(startLevel(target)));
  const from = fitting.length ? fitting : open;
  const begun = from.find((l) => target.lessons[l.id]?.learned);
  if (begun) return begun;
  const [last] = Object.entries(target.lessons).filter(([, l]) => l.done).sort((a, b) => b[1].done - a[1].done);
  const wantsTopic = last && !last[0].includes("-topic-");
  return from.find((l) => Boolean(l.topic) === Boolean(wantsTopic)) ?? from[0];
}

// ---- One lesson -----------------------------------------------------------------

export function shuffled(all, chance = Math.random) {
  const list = [...all];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(chance() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** Up to `count` phrases of finished lessons, those practised longest ago first. */
export function earlierPhrases(target, id, except, count = 2) {
  const finished = Object.entries(target.lessons).filter(([key, l]) => l.learned && key !== except).sort((a, b) => a[1].learned - b[1].learned);
  return finished.slice(0, count).flatMap(([key, l]) => {
    const lesson = COURSE.find((c) => c.id === key);
    const phrases = l.phrases ?? (lesson ? phrasesIn(lesson, id) : []);
    return shuffled(phrases.filter((x) => !isReported(target, x.answer))).slice(0, 1);
  });
}

/**
 * First every new phrase is heard and repeated. Then all are recalled from their meaning, in
 * another order and mixed with earlier ones. What had to be shown comes back at the end.
 */
export function newRun(phrases, earlier = [], chance = Math.random) {
  const recall = shuffled([...phrases, ...earlier], chance).map((phrase) => ({ kind: "recall", phrase }));
  return { queue: [...phrases.map((phrase) => ({ kind: "learn", phrase })), ...recall], at: 0, tries: 0, hint: null, verdict: null, first: 0, asked: recall.length };
}

export const step = (run) => run.queue[run.at];

/** Returns "right", "try" (once more, before the answer is shown) or "shown". */
export function answered(run, result) {
  run.tries += 1;
  if (result.right) {
    if (run.tries === 1 && !step(run).again) run.first += 1;
    run.verdict = result;
    return "right";
  }
  if (run.tries === 1) {
    run.hint = result;
    return "try";
  }
  return shown(run, result);
}

/** Shows the answer. The phrase returns later, but not for ever. */
export function shown(run, { better, pinyin, why = "" } = {}) {
  const { phrase, again = 0 } = step(run);
  run.verdict = { right: false, better: better ?? phrase.answer, pinyin: better ? pinyin : phrase.pinyin, why };
  if (again < 2) run.queue.push({ kind: "recall", phrase, again: again + 1 });
  return "shown";
}

/** The answer that was shown was right after all: it counts, and need not come back. */
export function misheard(run) {
  if (run.queue.at(-1).phrase === step(run).phrase && run.queue.length - 1 > run.at) run.queue.pop();
  if (run.tries <= 1 && !step(run).again) run.first += 1;
  run.verdict = { ...run.verdict, right: true, better: step(run).phrase.answer, pinyin: step(run).phrase.pinyin, why: "" };
}

/** Takes a phrase out of what is left of the lesson. */
export function drop(run, phrase) {
  const left = run.queue.slice(run.at).filter((x) => x.phrase !== phrase);
  run.asked -= run.queue.slice(run.at).filter((x) => x.phrase === phrase && x.kind === "recall" && !x.again).length;
  run.queue = [...run.queue.slice(0, run.at), ...left];
  Object.assign(run, { tries: 0, hint: null, verdict: null });
}

export function advance(run) {
  Object.assign(run, { at: run.at + 1, tries: 0, hint: null, verdict: null });
}

/** Phrases that the model wrote, without repetitions. Null if there are too few. */
export function usable(phrases, id) {
  const good = phrases.filter((x, i) => x.english.trim() && x.answer.trim() && phrases.findIndex((y) => sameWords(x.answer, y.answer, id)) === i);
  return good.length >= 3 ? good : null;
}

// ---- The level test --------------------------------------------------------------

const ENOUGH = 2; // right answers that pass a level, and wrong ones that end the test

/** Asks for phrases of the course, harder ones with each level passed. */
export function newTest(id, chance = Math.random) {
  const items = Object.fromEntries(COURSE_LEVELS.map((level) => [level, shuffled(COURSE.filter((l) => l.level === level).flatMap((l) => phrasesIn(l, id)), chance)]));
  return { items, level: COURSE_LEVELS[0], asked: 0, right: 0, wrong: 0, result: null };
}

export const question = (test) => test.items[test.level][test.right + test.wrong];

/** The result is the first level that is not mastered yet. */
export function gradeTest(test, right) {
  test.asked += 1;
  test[right ? "right" : "wrong"] += 1;
  if (test.wrong === ENOUGH) test.result = test.level;
  else if (test.right === ENOUGH) {
    const next = Object.keys(LEVELS)[rank(test.level) + 1];
    if (COURSE_LEVELS.includes(next)) Object.assign(test, { level: next, right: 0, wrong: 0 });
    else test.result = next;
  }
}
