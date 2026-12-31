import test from "node:test";
import assert from "node:assert/strict";
import * as store from "../web/store.js";
import { CORRECTED, COURSE, COURSE_LEVELS, TOPICS } from "../web/course.js";
import { advance, allLessons, answered, drop, earlierPhrases, findLesson, gradeTest, lessonState, misheard, newRun, newTest, nextLesson, opener, question, shown, step, usable } from "../web/lessons.js";
import { makePlan, newClock, planText, tick, touch } from "../web/plan.js";
import { layout, treeView } from "../web/tree.js";
import { systemPrompt } from "../web/tutor.js";

const learner = (more) => ({ level: "A1", lessonLevel: null, lessons: {}, cards: [], reported: [], mistakes: [], sessions: [], facts: [], focus: "", goal: "", ...more });
const states = (target, topics = []) => Object.fromEntries(allLessons(topics).map((l) => [l.id, lessonState(target, l)]));

test("the course is complete in every language", () => {
  assert.deepEqual(COURSE_LEVELS, ["A0", "A1", "A2", "B1", "B2"]);
  assert.equal(new Set(COURSE.map((l) => l.id)).size, 40);
  for (const { id, phrases, goal, role } of COURSE) {
    assert.ok(goal && role, id);
    for (const list of Object.values(phrases)) assert.ok(list.length === 5 && list.every((p) => p.english && p.answer), id);
    // One syllable of pinyin for every character.
    for (const { answer, pinyin } of phrases.zh) {
      const vowels = pinyin.normalize("NFD").replace(/\p{M}/gu, "").match(/[aeiou]+/gi).length;
      assert.ok(vowels <= answer.match(/\p{Script=Han}/gu).length, `${answer} ${pinyin}`);
    }
  }
});

test("lessons unlock in order, from the learner's level on", () => {
  const me = learner({ lessonLevel: "A1" });
  const before = states(me, ["music"]);
  assert.equal(before["A0-when"], "open");
  assert.equal(before["A0-topic-music"], "open");
  assert.equal(before["A1-day"], "open");
  assert.equal(before["A1-family"], "locked");
  assert.equal(opener(findLesson("A1-family", [])).id, "A1-day");
  me.lessons = { "A1-day": { done: 1 }, "A1-family": { done: 2 } };
  const after = states(me, ["music"]);
  assert.equal(after["A1-topic-music"], "open");
  assert.equal(after["A1-table"], "open");
  assert.equal(after["A2-yesterday"], "locked");
  me.lessons["A1-plans"] = { done: 3 };
  assert.equal(states(me)["A2-yesterday"], "open"); // the end of a level opens the next
  assert.ok(Object.values(states(learner({ lessonLevel: "C1" }))).every((s) => s === "open"));
  // The level of free talking does not matter once the lessons have their own.
  assert.equal(states(learner({ level: "C1", lessonLevel: "A0" }))["A0-slower"], "locked");
});

test("the main path and the topics take turns", () => {
  const me = learner({ lessonLevel: "A1" });
  assert.equal(nextLesson(me, ["music"]).id, "A1-day");
  me.lessons = { "A1-day": { done: 1 }, "A1-family": { done: 2 } };
  assert.equal(nextLesson(me, ["music"]).id, "A1-topic-music");
  assert.equal(nextLesson(me, []).id, "A1-table");
  me.lessons["A1-table"] = { learned: 3 }; // begun, so it is finished first
  assert.equal(nextLesson(me, ["music"]).id, "A1-table");
  me.lessons = Object.fromEntries(COURSE.map((l) => [l.id, { done: 1 }]));
  assert.equal(nextLesson(me, []), undefined);
});

test("a phrase that had to be shown comes back, but not for ever", () => {
  const phrases = ["uno", "due"].map((answer) => ({ english: answer, answer }));
  const run = newRun(phrases, [{ english: "old", answer: "vecchio" }], () => 0);
  assert.deepEqual(run.queue.map((x) => x.kind), ["learn", "learn", "recall", "recall", "recall"]);
  advance(run);
  advance(run);
  assert.equal(answered(run, { right: false, better: "x" }), "try");
  assert.equal(run.verdict, null);
  assert.equal(answered(run, { right: false, better: "x" }), "shown");
  assert.equal(run.queue.length, 6);
  advance(run);
  assert.equal(answered(run, { right: true }), "right");
  advance(run);
  assert.equal(answered(run, { right: true }), "right");
  while (step(run)) {
    if (!run.verdict) shown(run);
    advance(run);
  }
  assert.equal(run.queue.length, 7);
  assert.equal(run.first, 2);
});

test("finished lessons lend a phrase to the next", () => {
  const me = learner({ lessons: { "A0-hello": { learned: 2 }, "A0-topic-art": { learned: 1, phrases: [{ english: "a", answer: "b" }] }, "A0-drink": { learned: 3 }, "A0-price": {} } });
  const lent = earlierPhrases(me, "it", "A0-price");
  assert.equal(lent.length, 2);
  assert.equal(lent[0].answer, "b");
  assert.ok(COURSE[0].phrases.it.includes(lent[1]));
  assert.equal(usable([{ english: "a", answer: "Ciao" }, { english: "b", answer: "ciao!" }, { english: "c", answer: "sì" }], "it"), null);
});

test("the level test stops at the first level that is too hard", () => {
  const take = (answers) => {
    const t = newTest("fr");
    for (const right of answers) {
      assert.ok(question(t).english);
      gradeTest(t, right);
    }
    return t;
  };
  assert.equal(take([false, false]).result, "A0");
  assert.equal(take([true, false, true, true, false, false]).result, "A1");
  assert.equal(take([true, true]).result, null);
  assert.equal(take(Array(10).fill(true)).result, "C1");
});

test("the plan fits the time, and changes with what is due", () => {
  const now = new Date(2026, 11, 26, 9).getTime();
  const kinds = (target, minutes, topics = []) => makePlan(target, minutes, topics, now).items.map((x) => x.kind);
  const card = { front: "a", streak: 0, due: now - 1 };
  const mistake = { pattern: "articles", said: "a", better: "b" };
  assert.deepEqual(kinds(learner(), 5), ["learn"]);
  assert.deepEqual(kinds(learner({ lessons: { "A1-day": { learned: 1 } } }), 5), ["use"]);
  assert.deepEqual(kinds(learner(), 15), ["learn", "use", "talk"]);
  assert.deepEqual(kinds(learner({ cards: Array(80).fill(card), mistakes: [mistake] }), 30), ["cards", "mistake", "learn", "use", "talk"]);
  assert.deepEqual(kinds(learner({ mistakes: [{ ...mistake, due: now + 1 }] }), 15), ["learn", "use", "talk"]);
  for (const minutes of [5, 10, 15, 20, 30, 45]) {
    const total = makePlan(learner({ cards: Array(80).fill(card), mistakes: [mistake] }), minutes, [], now).items.reduce((n, x) => n + x.minutes, 0);
    assert.ok(Math.abs(total - minutes) <= 3, `${minutes}: ${total}`);
  }
});

test("only the lesson that was planned is ticked off, and cards count down", () => {
  const plan = { items: [{ kind: "cards", count: 2, done: false }, { kind: "learn", lesson: "A1-day", done: false }] };
  tick(plan, "learn", { lesson: "A0-hello" });
  assert.equal(plan.items[1].done, false);
  tick(plan, "learn", { lesson: "A1-day" });
  assert.equal(plan.items[1].done, true);
  tick(plan, "cards");
  assert.equal(planText(plan.items[0], []), "Review 1 card");
  tick(plan, "cards");
  assert.equal(plan.items[0].done, true);
  tick(null, "cards");
});

test("a long pause does not count as learning", () => {
  const clock = newClock(0);
  assert.equal(touch(clock, 60_000), 1);
  assert.equal(touch(clock, 3_600_000), 3);
});

test("what was left unfinished gives minutes but no streak", () => {
  const now = new Date(2026, 11, 26, 9).getTime();
  store.state.languages.fr.sessions = [{ at: now, minutes: 4, finished: false }];
  store.state.languages.it.sessions = [];
  assert.equal(store.minutesToday(now), 4);
  assert.equal(store.streak(now), 0);
  store.state.languages.it.sessions = [{ at: now, minutes: 1 }];
  assert.equal(store.streak(now), 1);
});

test("the phrases of a lesson become cards for tomorrow", () => {
  const me = learner();
  store.addPhrases(me, COURSE[0].phrases.zh);
  assert.equal(me.cards.length, 5);
  assert.equal(store.dueCards(me).length, 0);
  assert.equal(store.dueCards(me, Date.now() + 86_400_000).length, 5);
});

test("no two lessons stand on each other in the map", () => {
  const { nodes, width } = layout(Object.keys(TOPICS).slice(0, 6));
  assert.equal(nodes.length, 70);
  for (const [i, a] of nodes.entries()) {
    assert.ok(a.x > 0 && a.x < width && a.y > 40 && a.y < 480);
    for (const b of nodes.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 80, `${a.lesson.id} ${b.lesson.id}`);
  }
  assert.doesNotMatch(treeView(learner(), ["music"], "A1-day"), /NaN|undefined/);
});

test("the tutor knows the phrases of the lesson, and the interests when talking freely", () => {
  const me = { ...learner(), topics: ["music"], focus: "articles" };
  const lesson = systemPrompt("it", me, { id: "lesson", title: "t", goal: "g", role: "a baker", phrases: ["Ciao."] });
  assert.match(lesson, /just learned these phrases: Ciao\./);
  assert.doesNotMatch(lesson, /articles|music/);
  assert.match(systemPrompt("it", me, { id: "free", goal: "g" }), /interested in: music/);
});

test("a phrase that was misheard counts as right, and does not come back", () => {
  const run = newRun([{ english: "tea", answer: "tè" }, { english: "yes", answer: "sì" }], [], () => 0);
  advance(run);
  advance(run);
  shown(run);
  assert.equal(run.queue.length, 5);
  misheard(run);
  assert.equal(run.queue.length, 4);
  assert.equal(run.verdict.right, true);
  assert.equal(run.first, 1);
});

test("a reported phrase leaves the lesson and rests until it is put back", () => {
  const phrases = ["uno", "due", "tre"].map((answer) => ({ english: answer, answer }));
  const run = newRun(phrases);
  drop(run, phrases[0]);
  assert.equal(run.queue.length, 4);
  assert.equal(run.asked, 2);
  assert.equal(step(run).phrase, phrases[1]);

  const me = learner({ cards: [{ front: "uno", back: "one", due: 0 }], lessons: { "A0-topic-art": { learned: 1, phrases: [phrases[0]] } } });
  store.report(me, me.cards[0]);
  store.report(me, me.cards[0]);
  assert.equal(me.reported.length, 1);
  assert.equal(store.dueCards(me).length, 0);
  assert.deepEqual(earlierPhrases(me, "it", ""), []);
  store.putBack(me, "uno");
  assert.equal(store.dueCards(me).length, 1);
});

test("a card made from a wrong phrase of the course is put right, and keeps its progress", () => {
  const phrases = COURSE.flatMap((l) => Object.values(l.phrases).flat());
  for (const [old, { front, pinyin }] of Object.entries(CORRECTED)) {
    assert.ok(!phrases.some((p) => p.answer === old), old);
    assert.ok(phrases.some((p) => p.answer === front && p.pinyin === pinyin), front);
  }
  global.fetch = async () => ({ ok: true });
  store.importData(JSON.stringify({ version: 1, languages: { fr: { cards: [{ front: "Je suis allergique aux noix.", back: "I am allergic to nuts.", streak: 3, due: 5 }] } } }));
  assert.deepEqual(store.state.languages.fr.cards, [{ front: "Je suis allergique aux fruits à coque.", back: "I am allergic to nuts.", streak: 3, due: 5 }]);
});
