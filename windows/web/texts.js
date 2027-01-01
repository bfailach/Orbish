// The language of the app itself. The texts are written in English where they are used, as
// tr`...`, and the files in the folder texts hold them in the other languages: the English text
// with {0}, {1} and so on for what is filled in, and its translation. A text that is missing
// there appears in English, and test/texts.test.js finds it.

import it from "./texts/it.js";
import fr from "./texts/fr.js";
import zh from "./texts/zh.js";

const TEXTS = { it, fr, zh };

/** The languages that the app speaks, each by its own name. */
export const TONGUES = { en: "English", it: "Italiano", fr: "Français", zh: "中文" };

let chosen = "en";
export const tongue = () => chosen;
export const useTongue = (id) => (chosen = Object.hasOwn(TONGUES, id) ? id : "en");

const fill = (text, values) => text.replace(/\{(\d)\}/g, (_, i) => values[i]);

/** A text in the language of the app: tr`Level ${n}`, or tr("Level {0}", n) where the text is kept elsewhere. */
export function tr(text, ...values) {
  const key = typeof text === "string" ? text : text.reduce((all, part, i) => `${all}{${i - 1}}${part}`);
  const table = TEXTS[chosen];
  return fill(table && Object.hasOwn(table, key) ? table[key] : key, values);
}

export const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

const NAMES = { it: "Italian", fr: "French", zh: "Chinese" };
/** The name of a language that is learned, as it stands in a sentence. */
export const languageName = (id) => tr(NAMES[id]);

/**
 * The language that helps with the one being learned: translations, tasks and explanations. It is
 * that of the app, unless the two are the same. Then it is English, or a task would give its answer away.
 */
export const helper = (learned) => (chosen === learned ? "en" : chosen);
