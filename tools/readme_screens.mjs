// Takes the screens of the README from the app itself, with a stand-in for Ollama, as in
// windows/test/screens.mjs: what Orby and the learner say is written below. Stop Ollama
// first, because this needs its port.
//
//     npm ci --prefix windows
//     PLAYWRIGHT=/path/to/playwright node tools/readme_screens.mjs    # writes docs/images
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? "playwright");

const PAGE = "http://localhost:47813";
const OUT = fileURLToPath(new URL("../docs/images/", import.meta.url));
const SIZE = { width: 1200, height: 750 };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const TURNS = [
  { reply: "Ciao! Ho appena chiuso l'officina.", question: "Che cosa hai fatto ieri sera?", feeling: "happy", translation: "Hi! I've just closed the workshop. What did you do last night?", hint: { text: "Sono rimasto a casa.", meaning: "I stayed at home." }, scene_done: false },
  { reply: "Al cinema, che bello!", question: "Quale film hai visto?", feeling: "curious", translation: "The cinema, how nice! Which film did you see?", hint: { text: "Ho visto una commedia.", meaning: "I saw a comedy." }, scene_done: false },
];
const SAID = "ieri sera ho andato al cinema";
const CHECK = { better: "Ieri sera sono andato al cinema.", why: "Andare takes essere in the past." };

let turn = 0;
const ollama = createServer(async (request, response) => {
  let body = "";
  for await (const chunk of request) body += chunk;
  const say = (part) => response.write(JSON.stringify(part) + "\n");
  if (request.url === "/api/version") say({ version: "screens" });
  else if (request.url === "/api/ps" || request.url === "/api/tags") say({ models: [{ name: "gemma4:12b" }] });
  else {
    const { format } = JSON.parse(body);
    if (!format) say({ done: true, done_reason: "load" });
    else {
      const answer = "better" in format.properties ? CHECK : TURNS[Math.min(turn++, TURNS.length - 1)];
      for (const content of JSON.stringify(answer).match(/[\s\S]{1,8}/g)) {
        say({ message: { content }, done: false });
        await wait(15);
      }
      say({ message: { content: "" }, done: true, done_reason: "stop", eval_count: 80, eval_duration: 2e9 });
    }
  }
  response.end();
}).listen(11434, "127.0.0.1");

const home = mkdtempSync(join(tmpdir(), "orbish-screens-"));
for (const recognizer of ["hearing", "hearing-european"]) mkdirSync(join(home, "Orbish", "voices", recognizer), { recursive: true });
const start = { version: 1, welcomed: true, topics: ["music", "food", "films"], minutes: 20, sparks: 460, languages: { it: { level: "A2", lessonLevel: "A2" }, fr: { level: "A1", lessonLevel: "A1" }, zh: { level: "A0", lessonLevel: "A0" } } };
mkdirSync(join(home, "Orbish"), { recursive: true });
writeFileSync(join(home, "Orbish", "data.json"), JSON.stringify(start));
const app = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../windows/", import.meta.url), stdio: "ignore", env: { ...process.env, APPDATA: home, LOCALAPPDATA: home } });
process.on("exit", () => app.kill());
for (let i = 0; i < 50 && !(await fetch(PAGE).catch(() => null)); i++) await wait(100);

const browser = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--enable-unsafe-swiftshader"] });
const context = await browser.newContext({ viewport: SIZE, deviceScaleFactor: 2, permissions: ["microphone"] });
// A voice that only takes its time.
await context.addInitScript(() => {
  Object.defineProperty(window, "speechSynthesis", { value: Object.assign(new EventTarget(), {
    getVoices: () => ["it-IT", "fr-FR", "zh-CN"].map((lang) => ({ lang, name: lang })),
    cancel() {},
    speak(u) { setTimeout(() => u.onstart(), 20); setTimeout(() => u.onend(), 400 + u.text.length * 45); },
  }) });
  window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
});
let heard = { text: "", silence: 0 };
await context.route("**/hear?*", (route) => route.fulfill({ json: route.request().postDataBuffer()?.length ? heard : { text: "", silence: 0 } }));
const page = await context.newPage();
await page.goto(PAGE);
await page.click('[data-do="skipVoices"]');
const shot = async (name) => {
  await wait(1500);
  await page.screenshot({ path: join(OUT, `${name}.jpg`), quality: 88 });
};
await page.click('.tabs [data-arg="lessons"]');
await shot("lessons");
await page.click('.tabs [data-arg="home"]');
await page.click("text=Shop");
await page.click("text=Headphones");
await shot("shop");

// A conversation, up to its first correction.
await page.click('.tabs [data-arg="home"]');
await page.click("#start");
await page.waitForSelector("#lines > .tutor.ready");
await page.waitForSelector("#stage.idle", { timeout: 15000 });
await page.keyboard.press("Space");
await page.waitForSelector("#stage.listening");
heard = { text: SAID, silence: 0 };
await wait(600);
heard = { ...heard, silence: 2000 };
await page.waitForSelector(".fix .better");
await page.waitForSelector("#stage.talking");
await page.waitForSelector("#stage.idle", { timeout: 15000 });
await shot("talk");

await browser.close();
ollama.close();
app.kill();
rmSync(home, { recursive: true });
process.exit(0);
