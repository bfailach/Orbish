// The stories: one for each topic and level, the same in all three languages. They are written
// by hand and not by the language model, which made mistakes the learner would have learned.
// The texts are in the folder stories, one file for each topic. A story starts with
// # level | English title | Italian | French | Chinese, and has one sentence on each line:
// English | Italian | French | Chinese | pinyin. A line with / begins the next of its five parts.
// The words worth keeping follow, with the number of the sentence that holds them:
// + sentence | English | Italian | French | Chinese | pinyin.

import art from "./stories/art.js";
import books from "./stories/books.js";
import films from "./stories/films.js";
import food from "./stories/food.js";
import games from "./stories/games.js";
import history from "./stories/history.js";
import music from "./stories/music.js";
import nature from "./stories/nature.js";
import sport from "./stories/sport.js";
import technology from "./stories/technology.js";
import travel from "./stories/travel.js";
import work from "./stories/work.js";
import { TOPICS } from "./course.js";
import { helper } from "./texts.js";

const ORDER = ["it", "fr", "zh"];
const TEXTS = { food, travel, music, films, sport, games, books, technology, work, nature, art, history };

const inLanguages = ([english, ...others], pinyin) =>
  Object.fromEntries(ORDER.map((id, i) => [id, { english, text: others[i], ...(id === "zh" && pinyin && { pinyin }) }]));

function parse(topic, source) {
  const all = [];
  let story;
  for (const row of source.trim().split("\n")) {
    const cells = row.replace(/^[#+] /, "").split(" | ");
    if (row.startsWith("# ")) {
      const [level, ...titles] = cells;
      all.push((story = { id: `${level}-${topic}`, level, topic, titles: inLanguages(titles), lines: [], words: [], parts: 1 }));
    } else if (row === "/") story.parts += 1;
    else if (row.startsWith("+ ")) story.words.push({ line: Number(cells[0]) - 1, ...inLanguages(cells.slice(1, 5), cells[5]) });
    else story.lines.push({ part: story.parts - 1, ...inLanguages(cells.slice(0, 4), cells[4]) });
  }
  return all;
}

export const STORIES = Object.entries(TEXTS).flatMap(([topic, source]) => parse(topic, source));
export const STORY_LEVELS = [...new Set(STORIES.map((s) => s.level))];

/** A text of a story, line, word or title, in the language that helps the learner of `id`. */
const inHelp = (texts, id) => texts[helper(id)]?.text ?? texts[id].english;
export const titleOf = (story, id) => inHelp(story.titles, id);

/** A story in one language: { id, level, topic, english, title, parts, lines, words }. `english` is in the language that helps. */
export function inLanguage(story, id) {
  const lines = story.lines.map((line) => ({ part: line.part, ...line[id], english: inHelp(line, id) }));
  return {
    ...story,
    english: titleOf(story, id),
    title: story.titles[id].text,
    lines,
    words: story.words.map((word) => ({ front: word[id].text, ...(word[id].pinyin && { pinyin: word[id].pinyin }), back: inHelp(word, id), example: lines[word.line].text })),
  };
}

/** The level at which the stories are told: the chosen one, or the nearest to the learner's own. */
export function storyLevel(target) {
  const level = target.storyLevel ?? target.level ?? target.lessonLevel;
  return STORY_LEVELS.includes(level) ? level : level === "C1" ? STORY_LEVELS.at(-1) : STORY_LEVELS[0];
}

/** The stories of a level, those on the learner's own topics first. */
export function storiesFor(level, topics) {
  const order = [...topics, ...Object.keys(TOPICS).filter((t) => !topics.includes(t))];
  return order.map((topic) => STORIES.find((s) => s.level === level && s.topic === topic)).filter(Boolean);
}

/** The first story that has not been told yet, or simply the first. */
export const nextStory = (target, stories) => stories.find((s) => !target.stories[s.id]?.told) ?? stories[0];

/** How many of the five parts must be told for the story to count as told. */
export const ENOUGH = 3;

/** Quotation marks are not spoken, and some of them would be taken for the end of a sentence. */
const aloud = (text) => text.replace(/«\s?|\s?»|[“”]/g, "").trim();

/**
 * The story from line `from` on as one text to be spoken, and `lineAt`, which tells
 * the line that a place in this text belongs to.
 */
export function script(story, from) {
  const starts = [];
  let text = "";
  for (const line of story.lines.slice(from)) {
    starts.push(text.length);
    text += `${aloud(line.text)} `;
  }
  return { text: text.trimEnd(), lineAt: (place) => from + Math.max(0, starts.findLastIndex((start) => start <= place)) };
}
