import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { LANGUAGES, LEVELS, SCENES } from "../web/languages.js";
import { COURSE, STEPS, TOPICS, goalText, phrasesIn, topicLesson } from "../web/course.js";
import { KINDS, ITEMS } from "../web/shop.js";
import { MODELS, systemPrompt } from "../web/tutor.js";
import { STORIES, inLanguage } from "../web/stories.js";
import { STATES } from "../web/tree.js";
import { TONES } from "../web/tones.js";
import { TONGUES, helper, tr, useTongue } from "../web/texts.js";

globalThis.speechSynthesis ??= Object.assign(new EventTarget(), { getVoices: () => [] });
const { ERRORS } = await import("../web/voice.js");

/** The texts in a source, as tr receives them: each tr`...`, with {0}, {1} for what is filled in, also inside one another. */
function written(source) {
  const found = [];
  const template = (i) => {
    let text = "";
    let n = 0;
    while (source[i] !== "`") {
      if (source[i] === "\\") (text += source[i + 1]), (i += 2);
      else if (source.startsWith("${", i)) (text += `{${n++}}`), (i = code(i + 2));
      else text += source[i++];
    }
    return [text, i + 1];
  };
  /** Reads on to the brace that closes what is filled in. */
  const code = (i) => {
    for (let open = 1; ; i++) {
      if (source[i] === "{") open++;
      else if (source[i] === "}" && !--open) return i + 1;
      else if (source[i] === "`") {
        const [text, end] = template(i + 1);
        if (/\btr$/.test(source.slice(i - 3, i))) found.push(text);
        i = end - 1;
      }
    }
  };
  for (const { index } of source.matchAll(/\btr`/g)) found.push(template(index + 3)[0]);
  return found;
}

const folder = new URL("../web/", import.meta.url);
const inCode = readdirSync(folder).filter((f) => f.endsWith(".js") && f !== "texts.js").flatMap((f) => written(readFileSync(new URL(f, folder), "utf8")));
const app = readFileSync(new URL("app.js", folder), "utf8");
const values = (name) => [...app.match(new RegExp(`const ${name} = \\{(.*)\\};`))[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
// These are kept in lists, and translated where they are shown.
const inLists = [
  ...values("PARTS"), ...values("STEPS"), "Talk", "Learn", "Progress", "Settings",
  ...Object.values(LANGUAGES).flatMap((l) => [l.name, l.place]), ...Object.values(LEVELS), ...Object.values(TOPICS), ...Object.values(STEPS).flat(),
  ...SCENES.flatMap((s) => [s.title, s.short, s.goal]), ...COURSE.flatMap((l) => [l.title, l.goal, l.role]),
  ...Object.values(KINDS), ...ITEMS.map((x) => x.name), ...Object.values(MODELS).map((m) => m.note), ...Object.values(STATES), ...Object.values(TONES), ...Object.values(ERRORS),
].filter(Boolean);
const ALL = [...new Set([...inCode, ...inLists])];
if (process.env.LIST) console.log(JSON.stringify(ALL));

const slots = (text) => (text.match(/\{\d\}/g) ?? []).sort().join();

for (const id of Object.keys(TONGUES).filter((id) => id !== "en")) {
  test(`every text is there in ${TONGUES[id]}`, async () => {
    const { default: texts } = await import(`../web/texts/${id}.js`);
    assert.deepEqual(ALL.filter((text) => !Object.hasOwn(texts, text)), [], "missing");
    assert.deepEqual(Object.keys(texts).filter((text) => !ALL.includes(text)), [], "no longer used");
    for (const [english, text] of Object.entries(texts)) {
      assert.equal(slots(text), slots(english), english);
      assert.doesNotMatch(text, /["<>&]/, english); // it is put into HTML as it is
    }
  });
}

test("the app's language helps, unless it is the one being learned", (t) => {
  t.after(() => useTongue("en"));
  const lesson = COURSE.find((l) => l.id === "A0-price");
  assert.equal(phrasesIn(lesson, "it")[0].english, "How much does it cost?");
  useTongue("fr");
  assert.equal(helper("it"), "fr");
  assert.equal(helper("fr"), "en");
  assert.deepEqual(phrasesIn(lesson, "it")[0], { english: "Combien ça coûte ?", answer: "Quanto costa?" });
  assert.equal(phrasesIn(lesson, "fr")[0].english, "How much does it cost?");
  const [story] = STORIES;
  assert.equal(inLanguage(story, "zh").lines[0].english, story.lines[0].fr.text);
  assert.equal(inLanguage(story, "fr").lines[0].english, story.lines[0].fr.english);
  const profile = { level: "A1", facts: [], topics: [] };
  assert.match(systemPrompt("it", profile, SCENES[0]), /a French speaker.*[^]*in natural French/);
  assert.match(systemPrompt("fr", profile, SCENES[0]), /an English speaker.*[^]*in natural English/);
  useTongue("nowhere");
  assert.equal(tr`Level ${1}`, "Level 1");
});

test("a lesson on a topic speaks the app's language, and English to the model", (t) => {
  t.after(() => useTongue("en"));
  const lesson = topicLesson("A0", "food");
  assert.equal(goalText(lesson), lesson.goal);
  useTongue("it");
  assert.notEqual(goalText(lesson), lesson.goal);
  assert.match(lesson.goal, /^Name three things that have to do with food and cooking/);
});
