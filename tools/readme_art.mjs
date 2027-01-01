// Draws the pictures of the README out of the app's own parts: its style sheet, the glass orb
// with its faces and lights, the posters, the pills and the map of lessons. So they
// change with the app.
//
//     PLAYWRIGHT=/path/to/playwright node tools/readme_art.mjs    # writes docs/images
//
// Requires ffmpeg. tools/readme_demo.mjs records the film and the screens.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? "playwright");

const WEB = fileURLToPath(new URL("../windows/web/", import.meta.url));
const OUT = fileURLToPath(new URL("../docs/images/", import.meta.url));
const PAGE = "http://orbish.test/";
const MIC = readFileSync(join(WEB, "app.js"), "utf8").match(/const MIC = `(.*?)`/)[1];

// The roadmap: a row for each step, with its lessons and the topic that branches off at the end.
const ROADMAP = [
  ["Next", "Understand more", ["Click any word", "Your own card list", "Ask why it was wrong"], "Past conversations"],
  ["Then", "Listen better", ["Accept everyday speech", "Faster in long answers", "Cards to listen to"], "Daily reminder"],
  ["Later", "Go further", ["Reviews that adapt", "Short grammar pages", "Lessons for C1"], "Single sounds"],
];

function roadmap() {
  const width = 1200;
  const row = 236;
  const columns = [330, 560, 790];
  const drop = [0, 44, 0];
  let seed = 7;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const points = [];
  for (let x = 0; x < width; x += 92) for (let y = 0; y < ROADMAP.length * row; y += 132) points.push([x + chance() * 80, y + chance() * 110]);
  const net = points.flatMap((a, i) => points.slice(i + 1, i + 9).filter((b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 128).map((b) => `M${a.map(Math.round)}L${b.map(Math.round)}`)).join("");
  const wires = [];
  const parts = ROADMAP.map(([name, about, lessons, topic], r) => {
    const y = r * row + 92;
    const at = columns.map((x, i) => [x, y + drop[i]]);
    wires.push([`M0 ${y}H${at[0][0]}`, r ? "" : "open"], [`M${at[0]}H${at[0][0] + 93}l44 44H${at[1][0]}`, ""], [`M${at[1]}H${at[1][0] + 93}l44 -44H${at[2][0]}`, ""], [`M${at[2]}H${width}`, ""], [`M${at[2]}H930l44 44H1010`, ""]);
    const node = ([x, top], kind, label, text) => `<div class="node ${kind}" style="left:${x}px;top:${top}px"><i>${label}</i><span>${text}</span></div>`;
    return `<div class="gate" style="left:56px;top:${y + 74}px"><b>${name}</b>${about}</div>${at.map((place, i) => node(place, r + i ? "" : "open", r * 3 + i + 1, lessons[i])).join("")}${node([1010, y + 44], "topic", "", topic)}`;
  });
  return `<div class="map" style="width:${width}px;height:${ROADMAP.length * row}px"><svg viewBox="0 0 ${width} ${ROADMAP.length * row}"><path class="mesh" d="${net}"/><path class="dust" d="${points.map((p) => `M${p.map(Math.round)}h.1`).join("")}"/>${wires.map(([d, kind]) => `<path class="wire ${kind}" d="${d}"/>`).join("")}</svg>${parts.join("")}</div>`;
}

const languages = (flag) => `<div class="languages">${[["it", "Italian"], ["fr", "French"], ["zh", "Chinese"]].map(([id, name], i) => `<button aria-pressed="${!i}">${flag(id)}${name}</button>`).join("")}</div>`;
const tabs = `<nav class="tabs">${["Talk", "Learn", "Review", "Progress", "Settings"].map((name, i) => `<button ${i ? "" : 'aria-current="page"'}>${name}</button>`).join("")}</nav>`;
const picks = (all) => `<div class="picks">${all.map((name, i) => `<button aria-pressed="${!i}">${name}</button>`).join("")}</div>`;
const memories = ["Has a dog called Pepe.", "Starts a new job in March.", "Is going to cook on Saturday."];
const days = [1, 3, 7, 16, 35, 80];

// Each poster: its height, the two halves of its title, Orby's mood and face, its light and what it has on, and what stands below.
const POSTERS = {
  hero: { height: 560, title: ["Speak with", "Orby"], face: "happy", top: true, below: `<p class="tagline">Learn a language by speaking it</p>` },
  stories: { height: 470, title: ["Sixty", "stories"], face: "curious", light: "ocean", below: picks(["Music", "Food", "Films", "Travel", "Sport", "Games", "Books", "Technology", "Work", "Nature", "Art", "History"]) },
  review: { height: 500, title: ["Say it", "aloud"], face: "amused", light: "rose", below: `<div class="days"><svg viewBox="0 0 900 52"><path class="wire open" d="M26 26H186"/><path class="wire" d="M186 26H874"/></svg>${days.map((n, i) => `<div class="node ${i < 2 ? "open" : ""}"><i>${n}</i></div>`).join("")}</div><p class="soft">Days until a card comes back</p>` },
  memory: { height: 520, title: ["Orby", "remembers"], face: "touched", light: "ember", below: `<div class="facts">${memories.map((fact) => `<div class="pane"><p>${fact}</p><div><button class="link">Change</button><button class="link">Forget</button></div></div>`).join("")}</div>` },
};
const PILLS = {
  "pill-get": ["primary", `${MIC}<span>Get Orbish</span>`],
  "pill-start": ["quiet", "First conversation"],
  "pill-guide": ["quiet", "User guide"],
  "pill-next": ["quiet", "What comes next"],
};

// What a picture needs beyond the app: it is read at about three quarters of its size.
const STYLE = `
html,body{background:#0000}
#app{position:relative;z-index:0;border-radius:28px;overflow:hidden;background:#000}
#app>#lights{position:absolute;inset:0;z-index:-1}
body{--small:19px;--body:21px;--lead:24px}
.bar{min-height:88px}
.poster .stage{width:min(36vw,58vh)}
.hero .poster .stage{width:min(36vw,64vh)}
.half>span{font-size:min(150px,30vh,calc(100cqi / (var(--letters) * .56)))}
.below{overflow:hidden;padding-bottom:30px}
.tagline{font-size:28px;letter-spacing:-.02em;color:var(--soft)}
.days{position:relative;display:flex;justify-content:space-between;width:900px}
.days svg{position:absolute;inset:0;fill:none}
.days .node{position:relative;margin:0;width:52px;height:52px}
.facts{display:grid;grid-template-columns:repeat(3,1fr);gap:18px;width:100%;text-align:left}
.facts .pane{display:grid;gap:16px;align-content:space-between;padding:20px 24px}
.facts .link{margin-right:8px}
.gate{width:200px}
.node span{width:190px;text-align:center}
.half:first-child{margin-left:48px}.half:last-child{margin-right:48px}
.pills{display:inline-flex;padding:2px;border-radius:99px}
.pills button{min-height:60px;padding:0 30px;font-size:24px;color:#fff;background:#15121f;border-color:#8f86ff88}
.pills .primary{color:#000;background:#fff;border-color:#8f86ff88}
.pills .primary svg{width:28px;height:28px}`;

const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ deviceScaleFactor: 2 });
page.on("pageerror", (error) => { throw error; });
const types = { ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
const shell = `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><link rel="stylesheet" href="styles.css"><style>${STYLE}</style><body><canvas id="lights" hidden></canvas><main id="app"></main></body></html>`;
await page.route(`${PAGE}**`, (route) => {
  const path = new URL(route.request().url()).pathname.slice(1);
  return route.fulfill(path ? { body: readFileSync(join(WEB, path)), contentType: types[extname(path)] } : { body: shell, contentType: "text/html" });
});
const scratch = mkdtempSync(join(tmpdir(), "orbish-art-"));

async function picture(name, size, draw, argument, box = "#app") {
  await page.setViewportSize(size);
  await page.goto(PAGE);
  await page.evaluate(draw, argument);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
  const png = join(scratch, `${name}.png`);
  await page.locator(box).screenshot({ path: png, omitBackground: true });
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", png, "-c:v", "libwebp", "-quality", "88", join(OUT, `${name}.webp`)]);
}

/** Runs in the page: puts a screen there, lit and alive as in the app. */
const screen = async ({ html, title, face, light, below, name, top }) => {
  const [{ stage }, { titleView }, shop, glass, lights] = await Promise.all(["stage", "poster", "shop", "glass", "lights"].map((file) => import(`/${file}.js`)));
  const chosen = shop.find(light ?? "dawn");
  const app = document.querySelector("#app");
  app.className = name;
  app.innerHTML = html ?? `${top ?? ""}<div class="poster"><h1>${titleView(title)}</h1>${stage("idle", face)}<div class="below">${below}</div></div>`;
  app.prepend(document.querySelector("#lights"));
  for (const [key, color] of Object.entries(shop.accents(chosen))) if (color) document.documentElement.style.setProperty(key, color);
  glass.setLight(chosen);
  lights.colorLights(chosen);
  glass.enliven(document.querySelector("#stage"), true);
  lights.showLights(true);
};

// The flags are needed here, outside the page.
const { flag } = await import(new URL("../windows/web/flags.js", import.meta.url));
for (const [name, { height, top, ...poster }] of Object.entries(POSTERS)) {
  await picture(name, { width: 1200, height }, screen, { name, ...poster, top: top && `<header class="bar"><div class="left">${languages(flag)}</div><b class="logo">orbish</b><div class="right">${tabs}</div></header>` });
}
await picture("roadmap", { width: 1200, height: 708 }, screen, { name: "roadmap", html: roadmap() });
for (const [name, [kind, text]] of Object.entries(PILLS)) {
  await picture(name, { width: 600, height: 120 }, (html) => (document.body.innerHTML = html), `<div class="pills"><button class="${kind}">${text}</button></div>`, ".pills");
}
await browser.close();
rmSync(scratch, { recursive: true });
