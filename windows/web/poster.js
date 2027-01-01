import { tongue } from "./texts.js";

// The poster: a title in very large type, one half on each side of the orb.

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** How wide a text is, counted in letters. A Chinese character takes the room of almost two. */
const width = (text) => [...text].reduce((sum, c) => sum + (/\p{Script=Han}/u.test(c) ? 1.8 : 1), 0);

/** The words of a Chinese title. Its punctuation stays with the word before. */
const chineseWords = (title) => [...new Intl.Segmenter("zh", { granularity: "word" }).segment(title)].reduce((all, { segment, isWordLike }) => (isWordLike || !all.length ? [...all, segment] : [...all.slice(0, -1), all.at(-1) + segment]), []);

/** Cuts a title between two words so that its halves are as equal as they can be. */
export function halves(title) {
  // Chinese has no spaces, and the one before a French question mark does not end a word.
  const chinese = /^[^\s]*\p{Script=Han}[^\s]*$/u.test(title.trim());
  const words = chinese ? chineseWords(title.trim()) : title.trim().split(/[^\S\u00a0]+/);
  const space = chinese ? "" : " ";
  let best = [title.trim(), ""];
  for (let i = 1; i < words.length; i++) {
    const cut = [words.slice(0, i).join(space), words.slice(i).join(space)];
    if (Math.max(...cut.map(width)) < Math.max(...best.map(width))) best = cut;
  }
  return best;
}

/** How many letters must fit on a line for a half to take two lines at most. */
export const letters = (half) => (/\p{Script=Han}/u.test(half) && half.length > 4
  ? Math.ceil(width(half) / 2 + 2) // it may break between any two characters
  : Math.ceil(Math.max(...half.split(" ").map(width), half.includes(" ") ? width(half) / 2 + 1 : 0)));

/** `title` is a text, or its two halves. */
export function poster(title, orb, below, speech = tongue()) {
  const cut = typeof title === "string" ? halves(title) : title;
  return `<div class="poster"><h1 id="title" lang="${speech}">${titleView(cut)}</h1>${orb}<div class="below" id="below">${below}</div></div>`;
}

export const titleView = (cut) => cut.map((half) => `<span class="half" style="--letters:${Math.max(...cut.map(letters))}"><span>${esc(half)}</span></span>`).join(" ");
