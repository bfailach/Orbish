// The lessons as a map of lit nodes: the main path from left to right, and the
// learner's topics branching off from it.

import { LEVELS } from "./languages.js";
import { COURSE_LEVELS } from "./course.js";
import { allLessons, lessonState } from "./lessons.js";
import { tr } from "./texts.js";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const COLUMN = 156;
const GATE = 210; // the room for the name of a level
const HEIGHT = 520;
const MIDDLE = 268;
const PATH = [0, 0, 74, 74, 0, 0, -74, -74]; // how far each place of a level is below the middle
const BRANCH = { 1: -1, 2: 1, 3: 1, 4: -1, 5: 1, 6: -1 }; // up or down

/** Where every lesson is: { width, nodes, links, levels }. */
export function layout(topics) {
  const nodes = [];
  const width = COURSE_LEVELS.length * (PATH.length * COLUMN + GATE) + 60;
  const levels = COURSE_LEVELS.map((level, i) => ({ level, x: i * (PATH.length * COLUMN + GATE) + 48 }));
  for (const lesson of allLessons(topics)) {
    const { x } = levels.find((l) => l.level === lesson.level);
    const side = BRANCH[lesson.place];
    nodes.push({
      lesson,
      x: x + GATE + lesson.place * COLUMN + (lesson.after ? 40 : 0),
      y: MIDDLE + PATH[lesson.place] + (lesson.after ? side * 112 : 0),
    });
  }
  const main = nodes.filter((n) => !n.lesson.after);
  const links = main.slice(1).map((to, i) => [main[i], to]);
  for (const to of nodes.filter((n) => n.lesson.after)) links.push([main.find((n) => n.lesson.id === to.lesson.after), to]);
  return { width, nodes, links, levels };
}

/** A line that runs level and turns by 45 degrees, like a wire on a board. */
function wire(a, b) {
  const rise = Math.abs(b.y - a.y);
  const run = b.x - a.x;
  if (rise > run) return `M${a.x} ${a.y}L${b.x} ${a.y + Math.sign(b.y - a.y) * run}V${b.y}`;
  const flat = (run - rise) / 2;
  return `M${a.x} ${a.y}H${a.x + flat}L${b.x - flat} ${b.y}H${b.x}`;
}

/** Faint points and lines behind the path. They are the same on every visit. */
function backdrop(width) {
  let seed = 7;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const points = [];
  for (let x = 0; x < width; x += 92) for (let row = 0; row < 4; row++) points.push([x + chance() * 80, row * 132 + chance() * 110]);
  const near = points.flatMap((a, i) => points.slice(i + 1, i + 7).filter((b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 128).map((b) => `M${a[0].toFixed()} ${a[1].toFixed()}L${b[0].toFixed()} ${b[1].toFixed()}`));
  return `<path class="mesh" d="${near.join("")}"/><path class="dust" d="${points.map(([x, y]) => `M${x.toFixed()} ${y.toFixed()}h.1`).join("")}"/>`;
}

export const STATES = { done: "finished", open: "open", locked: "locked" };

export function treeView(target, topics, chosen) {
  const { width, nodes, links, levels } = layout(topics);
  const state = new Map(nodes.map((n) => [n, lessonState(target, n.lesson)]));
  const lines = links.map(([a, b]) => {
    const kind = state.get(b) === "locked" ? "locked" : state.get(a) === "done" && state.get(b) === "done" ? "done" : "open";
    return `<path class="wire ${kind}" d="${wire(a, b)}"/>${kind === "open" && state.get(a) === "done" ? `<path class="pulse" pathLength="100" d="${wire(a, b)}"/>` : ""}`;
  }).join("");
  return `<div class="map" style="width:${width}px;height:${HEIGHT}px">
    <svg viewBox="0 0 ${width} ${HEIGHT}" aria-hidden="true">${backdrop(width)}${lines}</svg>
    ${levels.map(({ level, x }) => `<div class="gate" style="left:${x}px;top:${MIDDLE - 150}px"><b>${level}</b>${tr(LEVELS[level])}</div>`).join("")}
    ${nodes.map((n) => {
      const { id, topic, place } = n.lesson;
      const title = tr(n.lesson.title);
      return `<button class="node ${state.get(n)} ${topic ? "topic" : ""} ${topic && BRANCH[place] < 0 ? "above" : ""}" style="left:${n.x}px;top:${n.y}px" data-do="pickLesson" data-arg="${id}" aria-pressed="${id === chosen}" aria-label="${esc(title)}, ${n.lesson.level}, ${tr(STATES[state.get(n)])}"><i>${topic ? "" : place + 1}</i><span>${esc(title)}</span></button>`;
    }).join("")}</div>`;
}
