// Drives the interface in every language that the app speaks, and looks for texts that do not
// fit. Usage: node test/languages.mjs <output folder>
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? "playwright");
const [, , out] = process.argv;
const PAGE = "http://localhost:47813";
const SETTINGS = { en: "Settings", it: "Impostazioni", fr: "Réglages", zh: "设置" };
const TALK = { it: "Parla con Orby", fr: "Parle avec Orby", zh: "和Orby 聊聊" }; // by the language that is learned

const ollama = createServer((request, response) => {
  const answer = { "/api/version": { version: "test" }, "/api/ps": { models: [] }, "/api/tags": { models: [{ name: "gemma4:12b" }] } }[request.url];
  response.end(JSON.stringify(answer ?? { done: true, done_reason: "load" }) + "\n");
}).listen(11434, "127.0.0.1");

const home = mkdtempSync(join(tmpdir(), "orbish-"));
for (const recognizer of ["hearing", "hearing-european"]) mkdirSync(join(home, "Orbish", "voices", recognizer), { recursive: true });
const learner = {
  level: "A2", lessonLevel: "A2", goal: "", sessions: [{ at: Date.now(), minutes: 5, title: "Just talk", summary: "", kind: "talk" }],
  mistakes: [{ pattern: "Verb at the end", said: "a b c", better: "a c b" }], cards: [{ id: "1", front: "Ciao!", back: "Hello!", example: "", streak: 0, due: 0 }, { id: "2", front: "Sì.", back: "Yes.", example: "", streak: 0, due: 0 }],
};
const FILE = join(home, "Orbish", "data.json");
writeFileSync(FILE, JSON.stringify({ version: 1, current: "it", welcomed: true, topics: ["nature", "films", "food"], memory: { facts: ["Likes noodles."], talks: ["it", "fr", "zh"].map((id) => ({ at: Date.now(), id, memory: "The learner told the tutor about a dog." })), ahead: [{ at: Date.now(), text: "Is going to paint the kitchen on Saturday." }] }, languages: { it: learner, fr: learner, zh: learner } }));
const app = spawn(process.execPath, ["server.mjs"], { cwd: new URL("..", import.meta.url), stdio: "ignore", env: { ...process.env, APPDATA: home, LOCALAPPDATA: home } });
process.on("exit", () => app.kill());
for (let i = 0; i < 50; i++) if (await fetch(`${PAGE}/status`).then(() => true, () => new Promise((r) => setTimeout(r, 100)))) break;

const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1120, height: 740 } });
page.setDefaultTimeout(8000);
const problems = [];
page.on("pageerror", (error) => problems.push(String(error)));
await page.goto(PAGE);
await page.click('[data-do="skipVoices"], .tabs', { timeout: 15000 });
await page.waitForSelector(".tabs");

const open = async (screen) => {
  if (["situations", "stories"].includes(screen)) await page.click('.tabs [data-arg="lessons"]');
  if (screen === "shop") await page.click('.tabs [data-arg="home"]');
  await page.click({ situations: '.parts [data-arg="situations"]', stories: '.parts [data-arg="stories"]', shop: '[data-do="go"][data-arg="shop"]' }[screen] ?? `.tabs [data-arg="${screen}"]`);
};
/** What is wider than its place, or lies outside the window. A title of wide letters may reach a little into the margin. */
const cut = () => page.evaluate(() => [...document.querySelectorAll(".bar, .bar button, .parts button, .half, button.primary, button.quiet, #offer, .today, .plan li, .pane, h1")]
  .filter((x) => x.clientWidth && !x.matches(".unseen") && (x.scrollWidth > x.clientWidth * (x.matches(".half") ? 1.1 : 1) + 1 || x.getBoundingClientRect().right > innerWidth + 1))
  .map((x) => `${x.tagName}.${x.className}: ${x.textContent.trim().slice(0, 50)}`));

for (const [tongue, settings] of Object.entries(SETTINGS)) {
  await page.click('.tabs [data-arg="settings"]');
  await page.selectOption("#tongue", tongue);
  assert.equal(await page.textContent(".wide h1"), settings);
  assert.equal(await page.getAttribute("html", "lang"), tongue);
  for (const size of [{ width: 1120, height: 740 }, { width: 1010, height: 700 }, { width: 870, height: 620 }]) {
    await page.setViewportSize(size);
    for (const screen of ["settings", "lessons", "situations", "stories", "review", "progress", "shop", "home"]) {
      await open(screen);
      for (const what of await cut()) problems.push(`${tongue}, ${screen}, ${size.width}: ${what}`);
      if (out) await page.screenshot({ path: join(out, `${tongue}-${size.width}-${screen}.png`) });
    }
  }
  for (const [id, title] of Object.entries(TALK)) {
    await page.click(`.languages [data-arg="${id}"]`);
    assert.equal(await page.textContent("#title"), title);
  }
  await page.click('.languages [data-arg="it"]');
}
assert.equal(JSON.parse(readFileSync(FILE, "utf8")).tongue, "zh");
await browser.close();
app.kill();
ollama.close();
assert.deepEqual(problems, []);
console.log("Language checks passed");
