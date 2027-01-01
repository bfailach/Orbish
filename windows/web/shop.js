// The app's own money and what it buys: looks for the orb, and nothing else. It is
// earned by learning, is never taken away for a mistake, and no real money is involved.

import { localDay, minutesToday, save, state } from "./store.js";
import { tr } from "./texts.js";

export const money = (n) => (n === 1 ? tr`1 spark` : tr`${n} sparks`);

/** What learning earns. A day of 15 minutes comes to about a hundred. */
export const EARN = {
  right: 2, // an answer from memory, or a card
  retry: 1, // the same at the second try
  sentence: 1, // of three words or more, without a mistake or put right, or repeated after the tutor
  learned: 10, // the phrases of a lesson, once
  practice: 15, // a mistake practised and passed
  aim: 20, // of a situation
  story: 20, // most of a story told in the learner's own words
  day: 20, // the daily minutes
};

// Light: six colours from the dark of the glass to the bright bottom, and `veil`, the faint light above.
// Face: the colour of the pixels while the tutor feels nothing in particular.
// Wear: parts drawn on the grid of stage.js, each with its colour first, then its top row. `around` the orb they may reach beyond it.
export const ITEMS = [
  { id: "dawn", kind: "light", name: "Dawn", price: 0, colors: ["#0a1048", "#2c2aa8", "#8a38d0", "#f0509c", "#ff9f9a", "#ffe9dc"], veil: "#4a3cdc" },
  { id: "ocean", kind: "light", name: "Ocean", price: 150, colors: ["#04163c", "#083c8c", "#0078be", "#14bec8", "#82ebd7", "#e8fff6"], veil: "#1e6edc" },
  { id: "rose", kind: "light", name: "Rose", price: 150, colors: ["#340824", "#8c1454", "#de3278", "#ff6e96", "#ffb0be", "#ffeeee"], veil: "#b4286e" },
  { id: "forest", kind: "light", name: "Forest", price: 200, colors: ["#042218", "#0a543a", "#189454", "#82cd46", "#d6ee78", "#faffde"], veil: "#148c5a" },
  { id: "ember", kind: "light", name: "Ember", price: 200, colors: ["#300a08", "#821414", "#d63418", "#ff781e", "#ffbe50", "#fff3d0"], veil: "#be281e" },
  { id: "moon", kind: "light", name: "Moon", price: 250, colors: ["#121622", "#3a425a", "#707c9c", "#aab8d2", "#d4deee", "#fafcff"], veil: "#5a6996" },
  { id: "aurora", kind: "light", name: "Aurora", price: 350, colors: ["#0a0e4a", "#4a22a0", "#1478a8", "#3cdc96", "#aaf5aa", "#eeffe8"], veil: "#8c3cdc" },

  { id: "ice", kind: "face", name: "Ice", price: 0, color: "#f4f9ff" },
  { id: "mint", kind: "face", name: "Mint", price: 80, color: "#8ff5c8" },
  { id: "sky", kind: "face", name: "Sky", price: 80, color: "#86ccff" },
  { id: "amber", kind: "face", name: "Amber", price: 100, color: "#ffc861" },
  { id: "lilac", kind: "face", name: "Lilac", price: 100, color: "#c9b2ff" },
  { id: "lime", kind: "face", name: "Lime", price: 120, color: "#d4ff5e" },

  { id: "nothing", kind: "wear", name: "Nothing", price: 0, parts: [] },
  { id: "cheeks", kind: "wear", name: "Red cheeks", price: 120, parts: [["#ff6f94", 8, "##...........##", "##...........##"]] },
  { id: "bow", kind: "wear", name: "Bow tie", around: true, price: 200, parts: [["#ff4f72", 17, "##.........##", "####.....####", "####.....####", "####.....####", "##.........##"], ["#ffb3c1", 18, "###", "###", "###"]] },
  { id: "glasses", kind: "wear", name: "Glasses", price: 250, parts: [["#6fd3ff", 1, "######...######", "#....#...#....#", "#....#####....#", "#....#...#....#", "#....#...#....#", "#....#...#....#", "######...######"]] },
  { id: "headphones", kind: "wear", name: "Headphones", around: true, price: 350, parts: [["#cdbcff", -6, "...........#########...........", ".........###.......###.........", ".......###...........###.......", "......##...............##......", ".....##.................##.....", "....##...................##....", "....#.....................#....", "...##.....................##...", "...#.......................#...", "..##.......................##..", "..#.........................#.."], ["#7a5cff", 4, "###.......................###", "###.......................###", "###.......................###", "###.......................###", "###.......................###", "###.......................###"]] },
  { id: "crown", kind: "wear", name: "Crown", around: true, price: 600, parts: [["#ffc93c", -9, "#....#....#", "##..###..##", "###########", "###########", "###########"], ["#ff4f72", -6, "#...#...#"]] },
];

/**
 * The colours of a light for the still picture, which was rendered in those of dawn: for each
 * of red, green and blue a table from dark to bright, as an SVG filter takes it.
 */
export function stillTables({ colors }) {
  const rgb = colors.map((color) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16) / 255));
  // How bright each colour of dawn is. What is darker is the glass itself, which stays grey.
  const stops = [[0, [0, 0, 0]], [0.085, [0.085, 0.085, 0.085]], [0.2, rgb[1]], [0.33, rgb[2]], [0.47, rgb[3]], [0.7, rgb[4]], [0.93, rgb[5]], [1, rgb[5]]];
  return [0, 1, 2].map((channel) => Array.from({ length: 41 }, (_, i) => {
    const next = Math.max(1, stops.findIndex(([at]) => at >= i / 40));
    const [[from, a], [to, b]] = [stops[next - 1], stops[next]];
    return (a[channel] + ((b[channel] - a[channel]) * (i / 40 - from)) / (to - from)).toFixed(3);
  }).join(" "));
}

export const KINDS = { light: "Light", face: "Face", wear: "To wear" };
export const itemsOf = (kind) => ITEMS.filter((x) => x.kind === kind);
export const find = (id) => ITEMS.find((x) => x.id === id);
export const owns = (item) => item.price === 0 || state.owned.includes(item.id);

/** What the orb has on: one item of each kind. `trying` stands in for its kind. */
export function look(trying) {
  return Object.fromEntries(Object.keys(KINDS).map((kind) => {
    const chosen = itemsOf(kind).find((x) => x.id === state.look[kind] && owns(x)) ?? itemsOf(kind)[0];
    return [kind, trying?.kind === kind ? trying : chosen];
  }));
}

/** Puts something on that is owned. */
export function wear(item) {
  if (owns(item)) state.look[item.kind] = item.id;
}

/** Buys something and puts it on. False if there is not enough money for it. */
export function buy(item) {
  if (!owns(item)) {
    if (state.sparks < item.price) return false;
    state.sparks -= item.price;
    state.owned.push(item.id);
  }
  wear(item);
  save();
  return true;
}

let show = () => {};
/** `handler` receives each amount that is earned. */
export const whenEarned = (handler) => (show = handler);

export function earn(what) {
  state.sparks += EARN[what];
  save();
  show(EARN[what]);
}

/** Rewards the daily minutes, once a day. */
export function rewardDay(now = Date.now()) {
  if (state.rewardedDay === localDay(now) || minutesToday(now) < state.minutes) return;
  state.rewardedDay = localDay(now);
  earn("day");
}

const dim = (color, share) => `color-mix(in oklab, ${color} ${share}%, #000)`;

/** The colours that the app takes from a light. Those of dawn are in styles.css, so it has none here. */
export function accents({ price, colors: [night, deep, middle, bright, pale] }) {
  const all = {
    "--lit": bright, "--rim": pale, "--shine": pale, "--net": bright,
    "--node": `radial-gradient(circle at 50% 110%, ${bright}, ${dim(middle, 85)} 45%, ${night} 80%)`,
    "--card": `radial-gradient(120% 100% at 50% 118%, ${bright}, ${dim(middle, 72)} 28%, ${dim(deep, 85)} 58%, ${dim(night, 70)} 88%)`,
    "--card-rim": bright, "--card-soft": `color-mix(in oklab, ${pale} 30%, #fff)`,
    "--ring": `conic-gradient(${middle}, ${bright}, ${pale}, ${bright}, ${middle})`,
    "--fill": `linear-gradient(90deg, ${middle}, ${pale})`, "--tick": pale,
  };
  return price ? all : Object.fromEntries(Object.keys(all).map((name) => [name, null]));
}

/** A small Orby with one thing on. Its parts lie on the grid of stage.js, one unit a cell. */
export function portrait({ id, parts, around }, { light, face }) {
  const cells = ([top, ...rows], aside) => rows.flatMap((row, y) => [...row].map((c, x) => (c === "#" ? `M${x - row.length / 2 + aside} ${top + y - 7.5}h1v1h-1z` : ""))).join("");
  const eyes = `<path fill="${face.color}" d="${cells([3, "..##.......##..", "..##.......##..", "..##.......##..", "..##.......##.."], 1)}${cells([10, "..#.........#..", "...##.....##...", ".....#####....."], 1)}"/>`;
  return `<svg class="portrait" viewBox="-16 -17 32 32" aria-hidden="true"><defs><linearGradient id="p-${id}" x2="0" y2="1">${["#15161b", "#15161b", ...light.colors.slice(1, 5)].map((c, i) => `<stop offset="${[0, 0.45, 0.6, 0.74, 0.87, 1][i]}" stop-color="${c}"/>`).join("")}</linearGradient></defs>
    <circle r="11.8" fill="url(#p-${id})" stroke="#5d6274" stroke-width=".7"/>${eyes}${parts.map(([color, ...part]) => `<path fill="${color}" stroke="#121316" stroke-width="1.4" paint-order="stroke" d="${cells(part, around ? 0 : 1)}"/>`).join("")}</svg>`;
}
