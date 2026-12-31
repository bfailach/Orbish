import test from "node:test";
import assert from "node:assert/strict";
import { TOPICS } from "../web/course.js";
import { STORIES, STORY_LEVELS, inLanguage, nextStory, script, storiesFor, storyLevel } from "../web/stories.js";
import { addWords } from "../web/store.js";

test("there is a story for every topic and level", () => {
  assert.deepEqual(STORY_LEVELS, ["A0", "A1", "A2", "B1", "B2"]);
  assert.deepEqual(STORIES.map((s) => s.id).sort(), Object.keys(TOPICS).flatMap((t) => STORY_LEVELS.map((l) => `${l}-${t}`)).sort());
});

test("every story is complete in all three languages", () => {
  for (const story of STORIES) {
    assert.equal(story.parts, 5, story.id);
    for (const id of ["it", "fr", "zh"]) {
      const { title, english, lines, words } = inLanguage(story, id);
      assert.ok(title && english, story.id);
      for (const line of lines) {
        assert.ok(line.text && line.english, `${story.id} ${id}: ${line.english}`);
        assert.equal(Boolean(line.pinyin), id === "zh", line.text);
        assert.equal(/\p{Script=Han}/u.test(line.text), id === "zh", line.text);
        assert.doesNotMatch(line.pinyin ?? "", /\p{Script=Han}|undefined/u);
      }
      assert.equal(new Set(words.map((w) => w.front)).size, 5, `${story.id} ${id}`);
      for (const word of words) {
        assert.ok(word.back && word.example, `${story.id}: ${word.front}`);
        if (id === "zh") assert.ok(word.pinyin && word.example.includes(word.front), `${story.id}: ${word.front}`);
      }
    }
  }
});

test("quotation marks leave no trace in the spoken text", () => {
  for (const story of STORIES) {
    for (const id of ["it", "fr"]) assert.doesNotMatch(script(inLanguage(story, id), 0).text, /[«»“”]|[.!?,]\p{L}| [.,]|  /u, story.id);
  }
});

test("a place in the spoken text leads back to its sentence", () => {
  for (const id of ["it", "zh"]) {
    const story = inLanguage(STORIES.find((s) => s.id === "A1-food"), id);
    for (const from of [0, 4]) {
      const { text, lineAt } = script(story, from);
      assert.doesNotMatch(text, /[«»“”]/);
      assert.equal(lineAt(0), from);
      assert.equal(lineAt(text.length - 1), story.lines.length - 1);
      const words = story.lines[from + 2].text.replace(/[«»“”]/g, "").slice(0, 4);
      assert.equal(lineAt(text.indexOf(words)), from + 2);
    }
  }
});

test("stories are offered at the learner's level, on their topics, and new ones first", () => {
  assert.equal(storyLevel({ level: "B1" }), "B1");
  assert.equal(storyLevel({ level: "C1" }), "B2");
  assert.equal(storyLevel({ level: "B1", storyLevel: "A0" }), "A0");
  const stories = storiesFor("A2", ["music", "art"]);
  assert.equal(stories.length, 12);
  assert.deepEqual(stories.slice(0, 2).map((s) => s.topic), ["music", "art"]);
  assert.equal(nextStory({ stories: { "A2-music": { told: 1 } } }, stories).topic, "art");
});

test("the words of a story return the next day", () => {
  const now = new Date(2026, 0, 5, 21).getTime();
  const target = { cards: [] };
  addWords(target, inLanguage(STORIES[0], "zh").words, now);
  assert.equal(target.cards.length, 5);
  for (const card of target.cards) assert.equal(new Date(card.due).getDate(), 6);
});
