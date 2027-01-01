// Opens the real window, with a stand-in for Ollama, and closes it again.
// Usage: node test/window.mjs <output folder>, with a display and Electron installed.
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { _electron } = require(process.env.PLAYWRIGHT ?? "playwright");
const electron = process.env.ELECTRON ?? require("electron");
const [, , out] = process.argv;
const PAGE = "http://localhost:47813";
const folder = fileURLToPath(new URL("..", import.meta.url));

const freed = [];
const ollama = createServer(async (request, response) => {
  let body = "";
  for await (const chunk of request) body += chunk;
  if (request.url === "/api/generate") freed.push(JSON.parse(body));
  const answers = { "/api/version": { version: "test" }, "/api/tags": { models: [{ name: "gemma4:12b" }] }, "/api/ps": { models: [{ name: "gemma4:12b" }, { name: "someone-else:7b" }] } };
  response.end(JSON.stringify(answers[request.url] ?? { done: true }) + "\n");
}).listen(11434, "127.0.0.1");

const home = mkdtempSync(join(tmpdir(), "orbish-window-"));
const env = { ...process.env, APPDATA: home, LOCALAPPDATA: home };
const args = [...(process.getuid?.() === 0 ? ["--no-sandbox"] : []), "--use-fake-device-for-media-stream", folder];
const open = async () => {
  const app = await _electron.launch({ executablePath: electron, args, env });
  const page = await app.firstWindow();
  await page.waitForSelector("text=Download Orby's voices");
  return [app, page];
};
const close = async (app) => {
  const ended = new Promise((resolve) => app.process().on("exit", resolve));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  await ended;
  assert.ok(await fetch(PAGE).then(() => false, () => true), "the server ends with the window");
};

let [app, page] = await open();
assert.equal(new URL(page.url()).origin, PAGE);
await page.screenshot({ path: `${out}/window.png` });

// The microphone and copying are allowed, the camera is not.
const media = (what) => page.evaluate((w) => navigator.mediaDevices.getUserMedia(w).then((s) => s.getTracks().length, (e) => e.name), what);
assert.equal(await media({ audio: true }), 1);
assert.equal(await media({ video: true }), "NotAllowedError");
await page.evaluate(() => navigator.clipboard.writeText("copied"));
assert.equal(await app.evaluate(({ clipboard }) => clipboard.readText()), "copied");

// A backup becomes a file.
const backup = join(home, "backup.json");
await app.evaluate(({ session }, path) => session.defaultSession.once("will-download", (_, item) => item.setSavePath(path)), backup);
await page.evaluate(async () => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([(await import("/store.js")).exportData()], { type: "application/json" }));
  link.download = "backup.json";
  link.click();
});
for (let i = 0; i < 50 && !existsSync(backup); i++) await page.waitForTimeout(100);
assert.equal(JSON.parse(readFileSync(backup, "utf8")).version, 1);

// A second start shows the window that is there.
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].minimize());
await new Promise((resolve) => spawn(electron, args, { env, stdio: "ignore" }).on("exit", resolve));
assert.deepEqual(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => w.isMinimized())), [false]);

// If the server ends by itself, it can be started again.
await app.evaluate(({ app, dialog }) => {
  dialog.showMessageBoxSync = () => 0; // Try again
  process.kill(app.getAppMetrics().find((p) => p.name === "Orbish server").pid);
});
await page.waitForEvent("load");
await page.waitForSelector("text=Download Orby's voices");

// What was changed just before closing is kept, and so is the size.
await page.click('[data-do="skipVoices"]');
await page.click('.languages [data-arg="fr"]');
await page.waitForSelector("text=Hi, I'm Orby");
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1000, 700));
await page.waitForTimeout(300);
await close(app);
assert.deepEqual(freed, [{ model: "gemma4:12b", keep_alive: 0 }]);
assert.equal(JSON.parse(readFileSync(join(home, "Orbish", "data.json"), "utf8")).current, "fr");

[app, page] = await open();
assert.deepEqual(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getSize()), [1000, 700]);
// The window does not leave Orbish.
await page.evaluate(() => void (location.href = "http://127.0.0.1:11434/api/version"));
await page.waitForTimeout(300);
assert.equal(await app.evaluate(({ BrowserWindow }) => new URL(BrowserWindow.getAllWindows()[0].webContents.getURL()).origin), PAGE);
await close(app);

// If what draws the window stops, it can be shown again. Playwright does not survive that, so Orbish runs without it.
const watch = join(home, "watch.cjs");
writeFileSync(watch, `
const { app, dialog } = require("electron");
const say = (...what) => console.log("window:", Date.now() - begun, ...what);
const begun = Date.now();
let asked = 0;
dialog.showMessageBoxSync = ({ message }) => (say("asks", message), asked++, 0); // Try again
app.on("web-contents-created", (_, page) => {
  page.on("render-process-gone", (_, { reason }) => say("stopped", reason));
  page.on("did-fail-load", (_, code, why) => say("did not load", code, why));
  page.once("did-finish-load", () => {
    say("shown");
    page.once("did-finish-load", () => app.exit(asked === 1 ? 0 : 2));
    page.forcefullyCrashRenderer();
  });
});
setTimeout(() => app.exit(3), 90000); // where crashes are written down, one can take long
`);
assert.equal(await new Promise((resolve) => spawn(electron, ["-r", watch, `--log-net-log=${join(home, "net.json")}`, ...args], { env, stdio: ["ignore", "inherit", "ignore"] }).on("exit", resolve)), 0);
assert.match(readFileSync(join(home, "Orbish", "log.txt"), "utf8"), /The window stopped: /);

// Starting Orbish contacts nothing beyond this PC.
const hosts = [...readFileSync(join(home, "net.json"), "utf8").matchAll(/"(?:https?|wss?):\/\/([^"/:\s]+)/g)].map(([, host]) => host);
assert.deepEqual([...new Set(hosts)].filter((host) => !["localhost", "127.0.0.1"].includes(host)), []);
assert.ok(hosts.includes("localhost"));
ollama.close();
console.log("Window checks passed");
