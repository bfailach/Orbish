// Records the demo of the README from the app itself, with a stand-in for Ollama, as in
// windows/test/screens.mjs: what Orby and the learner say is written below. It also takes
// the still pictures. Stop Ollama first, because this needs its port.
//
//     npm ci --prefix windows
//     PLAYWRIGHT=/path/to/playwright node tools/readme_demo.mjs    # writes docs/images
//
// Requires ffmpeg.
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { execFileSync, spawn } from "node:child_process";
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
  if (request.url === "/api/version") say({ version: "demo" });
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

const home = mkdtempSync(join(tmpdir(), "orbish-demo-"));
for (const recognizer of ["hearing", "hearing-european"]) mkdirSync(join(home, "Orbish", "voices", recognizer), { recursive: true });
const start = { version: 1, welcomed: true, topics: ["music", "food", "films"], minutes: 20, sparks: 460, languages: { it: { level: "A2", lessonLevel: "A2" }, fr: { level: "A1", lessonLevel: "A1" }, zh: { level: "A0", lessonLevel: "A0" } } };
mkdirSync(join(home, "Orbish"), { recursive: true });
writeFileSync(join(home, "Orbish", "data.json"), JSON.stringify(start));
const app = spawn(process.execPath, ["server.mjs"], { cwd: new URL("../windows/", import.meta.url), stdio: "ignore", env: { ...process.env, APPDATA: home, LOCALAPPDATA: home } });
process.on("exit", () => app.kill());
for (let i = 0; i < 50 && !(await fetch(PAGE).catch(() => null)); i++) await wait(100);

const browser = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--enable-unsafe-swiftshader"] });
const context = await browser.newContext({ viewport: SIZE, permissions: ["microphone"] });
// A voice that only takes its time.
await context.addInitScript(() => {
  Object.defineProperty(window, "speechSynthesis", { value: Object.assign(new EventTarget(), {
    getVoices: () => ["it-IT", "fr-FR", "zh-CN"].map((lang) => ({ lang, name: lang })),
    cancel() {},
    speak(u) { setTimeout(() => u.onstart(), 20); setTimeout(() => u.onend(), 400 + u.text.length * 45); },
  }) });
  window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
});
// The stills, at twice the size.
const stills = await (await browser.newContext({ viewport: SIZE, deviceScaleFactor: 2 })).newPage();
await stills.goto(PAGE);
await stills.click('[data-do="skipVoices"]');
const still = async (name) => {
  await wait(1500);
  await stills.screenshot({ path: join(OUT, `${name}.jpg`), quality: 88 });
};
await stills.click('.tabs [data-arg="lessons"]');
await still("lessons");
await stills.click('.parts [data-arg="stories"]');
await still("stories");
await stills.click('.tabs [data-arg="home"]');
await stills.click("text=Shop");
await stills.click("text=Headphones");
await still("shop");
await stills.close();

let heard = { text: "", silence: 0 };
await context.route("**/hear?*", (route) => route.fulfill({ json: route.request().postDataBuffer()?.length ? heard : { text: "", silence: 0 } }));
const page = await context.newPage();
await page.goto(PAGE);
await page.click('[data-do="skipVoices"]');
await page.waitForSelector("#start");
await page.waitForFunction(() => document.querySelector(".orb.live canvas")?.width > 100);
await wait(1200);

// The film: each frame as the browser draws it, with its time.
const film = mkdtempSync(join(tmpdir(), "orbish-film-"));
const frames = [];
const camera = await context.newCDPSession(page);
camera.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
  const file = join(film, `${frames.length}.jpg`);
  writeFileSync(file, Buffer.from(data, "base64"));
  frames.push({ file, at: metadata.timestamp });
  camera.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
});
await camera.send("Page.startScreencast", { format: "jpeg", quality: 95 });
await wait(1500);
await page.click("#start");
await page.waitForSelector("#lines > .tutor.ready");
await page.waitForSelector("#stage.idle", { timeout: 15000 });
await wait(900);
await page.keyboard.press("Space");
await page.waitForSelector("#stage.listening");
const words = SAID.split(" ");
for (let i = 1; i <= words.length; i++) {
  heard = { text: words.slice(0, i).join(" "), silence: 0 };
  await wait(330);
}
await wait(500);
heard = { ...heard, silence: 2000 };
await page.waitForSelector(".fix .better");
await page.waitForSelector("#stage.talking");
await page.waitForSelector("#stage.idle", { timeout: 15000 });
await wait(2600);
await camera.send("Page.stopScreencast");

const list = frames.map(({ file, at }, i) => `file '${file}'\nduration ${Math.max(0.01, (frames[i + 1]?.at ?? at + 0.1) - at).toFixed(3)}`).join("\n");
writeFileSync(join(film, "list.txt"), list);
console.log(`${frames.length} frames in ${(frames.at(-1).at - frames[0].at).toFixed(1)} s`);
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(film, "list.txt"), "-vf", "fps=12", "-c:v", "libwebp_anim", "-quality", "72", "-compression_level", "4", "-loop", "0", join(OUT, "orbish-demo.webp")]);

await browser.close();
ollama.close();
app.kill();
rmSync(film, { recursive: true });
rmSync(home, { recursive: true });
process.exit(0);
