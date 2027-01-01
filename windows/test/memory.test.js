import test from "node:test";
import assert from "node:assert/strict";
import * as store from "../web/store.js";
import { SCENES } from "../web/languages.js";
import { addFact, ago, beginning, change, emptyMemory, forget, hasBegun, learn, notes } from "../web/memory.js";
import { partialReply } from "../web/tutor.js";

const DAY = 86_400_000;
const NOW = new Date(2027, 0, 1, 20).getTime();
const [free, order] = SCENES;
const found = (more) => ({ memory: "", new_facts: [], outdated: [], plans: [], ...more });

test("conversations do not begin alike until everything has been used", () => {
  const memory = emptyMemory();
  const keys = Array.from({ length: 32 }, () => {
    const start = beginning(memory, free, [], NOW);
    hasBegun(memory, start);
    return start.key;
  });
  assert.equal(new Set(keys).size, 32);
  // Then the one used longest ago returns.
  assert.equal(beginning(memory, free, [], NOW).key, keys[0]);
  assert.match(beginning(memory, { ...free, topic: "music" }, [], NOW).message, /music/);
  assert.doesNotMatch(beginning(memory, { ...free, topic: "music" }, [], NOW).message, /TOPIC/);
});

test("Orby asks once how something went, and not on the day it was told", () => {
  const memory = emptyMemory();
  learn(memory, found({ plans: ["The learner was going to paint the kitchen."] }), { at: NOW - 2 * DAY, id: "it", known: [] });
  assert.equal(beginning(memory, free, [], NOW - 2 * DAY).next, undefined);
  const start = beginning(memory, free, [], NOW);
  assert.match(start.message, /2 days ago: "The learner was going to paint the kitchen/);
  assert.equal(memory.ahead.length, 1); // until the learner has answered
  hasBegun(memory, start);
  assert.equal(memory.ahead.length, 0);
  memory.ahead = [{ at: NOW - 40 * DAY, text: "Old." }];
  assert.equal(beginning(memory, free, [], NOW).next, undefined);
});

test("facts hold in every language, conversations in their own", () => {
  const memory = emptyMemory();
  assert.match(notes(memory, "it", [], NOW).join(), /not met/);
  learn(memory, found({ memory: "They spoke of jazz.", new_facts: ["Has a dog."] }), { at: NOW - DAY, id: "it", known: [] });
  assert.match(notes(memory, "it", [], NOW).join("\n"), /Has a dog[\s\S]*yesterday: They spoke of jazz/);
  assert.match(notes(memory, "fr", [], NOW).join("\n"), /Has a dog/);
  assert.doesNotMatch(notes(memory, "fr", [], NOW).join("\n"), /jazz/);
  // A conversation without a recap is not lost on Orby either.
  assert.match(notes(emptyMemory(), "it", [{ at: NOW, turns: [{ who: "tutor", text: "Ciao" }, { who: "learner", text: "Ho un gatto" }] }], NOW).join(), /earlier today[^]*Ho un gatto/);
  assert.equal(ago(NOW - 21 * DAY, NOW), "3 weeks ago");
});

test("a recap adds to the memory, and removes only what it names", () => {
  const memory = { ...emptyMemory(), facts: ["Works as a carpenter.", "Has a dog."] };
  const known = [...memory.facts];
  forget(memory, "facts", 1); // while the recap is being written
  const added = learn(memory, found({ new_facts: ["Is a teacher.", "is a teacher", " "], outdated: [1, 9] }), { at: NOW, id: "it", known });
  assert.deepEqual(added, ["Is a teacher."]);
  assert.deepEqual(memory.facts, ["Is a teacher."]);
  for (let i = 0; i < 50; i++) addFact(memory, `Fact ${i}`);
  assert.equal(memory.facts.length, 40);
  assert.equal(memory.facts.at(-1), "Fact 49");
});

test("what is forgotten or changed leaves no trace", () => {
  const memory = { ...emptyMemory(), facts: ["Has a dog.", "Is shy."], begun: ["Has a dog.", "Is shy."] };
  forget(memory, "facts", 0);
  change(memory, 0, "Is not shy.");
  assert.deepEqual(memory, { ...emptyMemory(), facts: ["Is not shy."] });
  change(memory, 0, " ");
  assert.deepEqual(memory, emptyMemory());
});

test("a situation is opened by somebody in another mood each time", () => {
  const moods = Array.from({ length: 12 }, () => beginning(emptyMemory(), order, [], NOW).message);
  assert.equal(new Set(moods).size, 12);
});

test("what older versions knew comes along, from every language", () => {
  const before = store.exportData();
  const talk = { at: 5, kind: "talk", minutes: 3 };
  store.importData(JSON.stringify({ version: 1, languages: {
    it: { facts: ["Has a dog."], sessions: [{ ...talk, title: "Just talk", summary: "You told Orby about your dog." }, { ...talk, title: "Order lunch", summary: "You ordered." }] },
    fr: { facts: ["has a dog", "Sings."] },
  } }));
  assert.deepEqual(store.state.memory, { ...emptyMemory(), facts: ["Has a dog.", "Sings."], talks: [{ at: 5, id: "it", memory: "The learner told Orby about the learner's dog." }] });
  assert.equal(store.state.languages.it.facts, undefined);
  const now = store.exportData();
  store.importData(now);
  assert.equal(store.exportData(), now);
  store.importData(before);
});

test("a question that the model repeats in English is said once", () => {
  const raw = (question) => JSON.stringify({ reply: "Ciao!", question });
  assert.equal(partialReply(raw("Suoni molto? Do you play a lot?")).value, "Ciao! Suoni molto?");
  assert.equal(partialReply(raw("你喜欢吗？ Do you?")).value, "Ciao! 你喜欢吗？");
  assert.equal(partialReply(JSON.stringify({ reply: "Bello, ma che cosa costruisci?", question: "Che cosa costruisci?" })).value, "Bello, ma che cosa costruisci?");
  assert.equal(partialReply(raw("Racconta.")).value, "Ciao! Racconta.");
});
