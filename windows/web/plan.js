// The plan of a day: what is due, what comes next, and talking for the rest of the time.

import { COURSE, topicName } from "./course.js";
import { nextLesson, findLesson } from "./lessons.js";
import { dueCards, dueMistakes, localDay } from "./store.js";
import { tr } from "./texts.js";

const CARD = 0.25; // minutes that a card takes
const MISTAKE = 4;
const LEARN = 5;
const USE = 5;
const LEAST_TALK = 3;

/**
 * Fills `minutes`. Cards come first because they are due today, but leave room
 * for something new. A lesson is cut in two when the time is short.
 */
export function makePlan(target, minutes, topics, now = Date.now()) {
  const items = [];
  let left = minutes;
  const add = (item) => {
    items.push({ ...item, done: false });
    left -= item.minutes;
  };
  const cards = Math.min(dueCards(target, now).length, Math.max(4, Math.floor((minutes * 0.4) / CARD)));
  if (cards) add({ kind: "cards", count: cards, minutes: Math.max(1, Math.round(cards * CARD)) });
  const [mistake] = dueMistakes(target, now);
  if (mistake && left >= MISTAKE + LEARN) add({ kind: "mistake", pattern: mistake.pattern, minutes: MISTAKE });
  const lesson = nextLesson(target, topics);
  if (lesson) {
    const learned = Boolean(target.lessons[lesson.id]?.learned);
    if (!learned) add({ kind: "learn", lesson: lesson.id, minutes: LEARN });
    if (learned || left >= USE - 1) add({ kind: "use", lesson: lesson.id, minutes: USE });
  }
  if (left >= LEAST_TALK || !items.length) {
    const day = Math.round(new Date(now).setHours(12, 0, 0, 0) / 86_400_000);
    add({ kind: "talk", topic: topics.length ? topics[day % topics.length] : null, minutes: Math.max(left, LEAST_TALK) });
  }
  return { day: localDay(now), items };
}

/** Ticks off what was finished. `amount` counts cards. */
export function tick(plan, kind, { lesson, amount = 1 } = {}) {
  const item = plan?.items.find((x) => x.kind === kind && !x.done && (!x.lesson || x.lesson === lesson));
  if (!item) return;
  if (item.count) item.count = Math.max(0, item.count - amount);
  item.done = !item.count;
}

export function planText(item, topics) {
  const title = item.lesson && tr(findLesson(item.lesson, topics)?.title ?? "");
  return {
    cards: () => (item.done ? tr`Cards reviewed` : item.count === 1 ? tr`Review 1 card` : tr`Review ${item.count} cards`),
    mistake: () => tr`Practise: ${item.pattern}`,
    learn: () => tr`Learn: ${title}`,
    use: () => tr`Use it: ${title}`,
    talk: () => (item.topic ? tr`Talk about ${topicName(item.topic)}` : tr`Talk about anything`),
  }[item.kind]();
}

export const coursePhrases = (lessonId, id) => COURSE.find((l) => l.id === lessonId)?.phrases[id];

// ---- Time ----------------------------------------------------------------------

const IDLE = 120_000; // a longer pause does not count as learning

export const newClock = (now = Date.now()) => ({ at: now, spent: 0 });

/** Call it whenever the learner does something. Returns the minutes spent so far. */
export function touch(clock, now = Date.now()) {
  clock.spent += Math.min(now - clock.at, IDLE);
  clock.at = now;
  return clock.spent / 60_000;
}
