// Drives the interface and its server in Chromium, with stand-ins for Ollama and
// for speech. test/window.mjs tests the window. Usage: node test/screens.mjs <output folder>
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? "playwright");
const [, , out] = process.argv;
const PAGE = "http://localhost:47813";

/** What a recap adds when Orby talked as itself. */
const LEARNED = { memory: "The learner told the tutor about <noodles>.", told: "You told Orby about <noodles>.", new_facts: ["Likes noodles."], outdated: [], plans: ["Is going to cook on Saturday."] };
const TURNS = [
  { reply: "你好！我刚下班，饿死了。", question: "你今天吃了什么？", feeling: "happy", pinyin: "Nǐ hǎo! Wǒ gāng xiàbān, è sǐ le. Nǐ jīntiān chī le shénme?", translation: "Hi! I just got off work and I'm starving. What did you eat today?", hint: { text: "我吃了面条。", pinyin: "Wǒ chī le miàntiáo.", meaning: "I ate noodles." }, scene_done: false },
  { reply: "面条很好！", question: "辣不辣？", feeling: "surprised", pinyin: "Miàntiáo hěn hǎo! Là bu là?", translation: "Noodles are great! Were they spicy? Yes.", hint: { text: "有一点辣。", pinyin: "Yǒu yìdiǎn là.", meaning: "A little spicy." }, scene_done: true },
];
const CHECK = { better: "我昨天吃了面条。", pinyin: "Wǒ zuótiān chī le miàntiáo.", why: "Time words go before the verb." };
const ENCOUNTERS = [
  { title: "The Wrong Suitcase", situation: "You are at the baggage belt. Someone is walking away with your suitcase, and theirs is still going round.", role: "a hurried traveller who is sure of being right", goal: "Stop them, and describe your suitcase.", complication: "The tag has come off.", new_goal: "Prove that it is yours." },
  { title: "One <Umbrella>", situation: "It pours at the bus stop.", role: "a shy student", goal: "Offer to share, and ask where they are going.", complication: "The last bus has gone.", new_goal: "Find another way home." },
];
const EXERCISES = { exercises: [["I bought tea yesterday.", "我昨天买了茶。"], ["She comes today.", "她今天来。"], ["We ate at home yesterday.", "我们昨天在家吃了饭。"], ["I work <tomorrow>.", "我明天工作。"]].map(([english, answer]) => ({ english, answer, pinyin: "pīnyīn" })) };
const VERDICTS = { "我昨天买茶了": { better: "我昨天买茶了。", pinyin: "p", why: "", fits: true }, "她来今天": { better: "她今天来。", pinyin: "Tā jīntiān lái.", why: "Time words go before the verb.", fits: true }, "你好": { better: "你好。", pinyin: "p", why: "", fits: false }, "mi alzo alle sei": { better: "Mi alzo alle sette.", why: "Seven is sette.", fits: true }, "boh": { better: "boh", why: "", fits: false } };
const RECAP = { summary: "You talked about food with Lin Yue.", went_well: "You answered in a full sentence.", mistakes: [{ pattern: "Time word after the verb", said: "我吃面条昨天", better: "我昨天吃了面条。" }], next_focus: "Put time words before the verb.", cards: [{ front: "面条", pinyin: "miàntiáo", back: "noodles", example: "我昨天吃了面条。" }] };

const PHRASES = { phrases: [["I play the guitar.", "Suono la chitarra."], ["I listen to music every day.", "Ascolto musica ogni giorno."], ["I like jazz.", "Mi piace il jazz."], ["Do you sing?", "Tu canti?"], ["I go to concerts.", "Vado ai concerti."]].map(([english, answer]) => ({ english, answer })) };
const CORRECTED = { "la nonna guarda": "La nonna guarda.", "lei prendere il libro": "Lei prende il libro.", "奶奶看书": "奶奶在看书。" };
/** What the model answers about a story: a question, a correction, or which parts were told. */
const aboutStory = (fields, task) => {
  if (fields.includes("question")) return { question: "Che cosa succede dopo?", pinyin: "p", english: "What happens next?" };
  if (fields.includes("told")) return { told: [true, true, false, true, false], went_well: "You told how it <began>." };
  return { better: CORRECTED[task.match(/The learner now says:\n\n(.*)/)[1]], pinyin: "Nǎinai zài kàn shū.", why: "After a person comes the form for that person." };
};
let reached = false; // what the recap says about the aim of a lesson
let installed = false;
let failNext = false;
let turn = 0;
let invented = 0;
let holdReply = Promise.resolve(); // keeps the first reply half written until released
let holdRecap = Promise.resolve();
const requests = [];
const ollama = createServer(async (request, response) => {
  let body = "";
  for await (const chunk of request) body += chunk;
  const say = (...parts) => parts.forEach((p) => response.write(JSON.stringify(p) + "\n"));
  if (request.url === "/api/version") say({ version: "test" });
  else if (request.url === "/api/ps") say({ models: [{ name: "gemma4:12b" }, { name: "someone-else:7b" }] });
  else if (request.url === "/api/tags") say({ models: installed ? [{ name: "gemma4:12b" }] : [] });
  else if (request.url === "/api/pull") {
    say({ status: "pulling", digest: "a", total: 8e9, completed: 3e9 });
    await new Promise((r) => setTimeout(r, 700));
    say({ status: "success" });
    installed = true;
  } else {
    const q = JSON.parse(body);
    requests.push({ url: request.url, origin: request.headers.origin, ...q });
    if (failNext && q.messages?.length) {
      failNext = false;
      response.statusCode = 500;
      say({ error: "out of memory" });
    } else if (q.format) {
      const fields = Object.keys(q.format.properties);
      const answer = /has heard this story/.test(q.messages[0].content) ? aboutStory(fields, q.messages[1].content) : fields.includes("english") ? { english: ["Noodles are great!", "Were they spicy?"] } : fields.includes("phrases") ? PHRASES : fields.includes("cards") ? { ...RECAP, ...(fields.includes("reached") && { reached }), ...(fields.includes("new_facts") ? LEARNED : fields.includes("memory") && { memory: "The learner shared an <umbrella> and promised to call." }) } : fields.includes("exercises") ? EXERCISES : fields.includes("fits") ? VERDICTS[q.messages[1].content.match(/The learner said: (.*)/)[1]] : fields.includes("better") ? CHECK : fields.includes("role") ? ENCOUNTERS[invented++ % 2] : TURNS[turn++];
      const parts = JSON.stringify(answer).match(/[\s\S]{1,8}/g);
      for (const [i, text] of parts.entries()) {
        if (answer.reply && i === 5) await holdReply;
        if (answer.next_focus && i === 5) await holdRecap;
        say({ message: { content: text }, done: false });
      }
      say({ message: { content: "" }, done: true, done_reason: "stop", eval_count: 80, eval_duration: 2e9 });
    } else say({ done: true, done_reason: "load" });
  }
  response.end();
}).listen(11434, "127.0.0.1");

const launch = (folder) => spawn(process.execPath, ["server.mjs"], { cwd: new URL("..", import.meta.url), stdio: "inherit", env: { ...process.env, APPDATA: folder, LOCALAPPDATA: folder } });
async function answering() {
  for (let i = 0; i < 50; i++) if (await fetch(`${PAGE}/status`).then(() => true, () => new Promise((r) => setTimeout(r, 100)))) return;
}

// What was kept under the former name, Trevoci, comes along.
const former = mkdtempSync(join(tmpdir(), "orbish-former-"));
mkdirSync(join(former, "Trevoci", "voices", "some-voice"), { recursive: true });
writeFileSync(join(former, "Trevoci", "data.json"), '{"version":1,"languages":{}}');
const moved = launch(former);
await answering();
assert.equal(await fetch(`${PAGE}/data`).then((r) => r.text()), '{"version":1,"languages":{}}');
assert.ok(existsSync(join(former, "Trevoci", "data.json")));
assert.ok(existsSync(join(former, "Orbish", "voices", "some-voice")));
assert.ok(!existsSync(join(former, "Trevoci", "voices")));
moved.kill();
await new Promise((resolve) => moved.on("exit", resolve));

const home = mkdtempSync(join(tmpdir(), "orbish-"));
// The helper model's lines come last, and must not hide that the main one is split.
mkdirSync(join(home, "Ollama"));
// Listening counts as downloaded. What it hears is made up below.
for (const recognizer of ["hearing", "hearing-european"]) mkdirSync(join(home, "Orbish", "voices", recognizer), { recursive: true });
writeFileSync(join(home, "Ollama", "server.log"), ["srv    load_model: loading model 'x'", "load_tensors: offloaded 20/49 layers to GPU", "load_tensors: offloaded 5/5 layers to GPU"].join("\r\n"));
const app = launch(home);
process.on("exit", () => app.kill()); // also when a check fails
await answering();

// Other websites must not reach the data or the model.
const { request } = await import("node:http");
const withHost = (host) => new Promise((resolve) => request({ host: "127.0.0.1", port: 47813, path: "/data", headers: { host } }, (r) => resolve(r.statusCode)).end());
assert.equal(await withHost("evil.example:47813"), 403);
assert.equal((await fetch(`${PAGE}/data`, { method: "PUT", body: "{}" })).status, 403);
assert.equal((await fetch(`${PAGE}/api/chat`, { method: "POST", body: "{}" })).status, 403);
assert.equal((await fetch(`${PAGE}/data`, { method: "PUT", body: "{half", headers: { "x-orbish": "1" } })).status, 400);
for (const body of ["null", "[]", "{}", '{"version":1}', '{"version":1,"languages":null}']) assert.equal((await fetch(`${PAGE}/data`, { method: "PUT", body, headers: { "x-orbish": "1" } })).status, 400, body);
assert.equal((await fetch(`${PAGE}/%2e%2e/server.mjs`)).status, 404);
assert.equal((await fetch(`${PAGE}/..%5cserver.mjs`)).status, 404);
assert.equal((await fetch(`${PAGE}/api/delete`, { method: "POST", body: "{}", headers: { "x-orbish": "1" } })).status, 405);

const browser = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--enable-unsafe-swiftshader"] });
const problems = [];
const context = await browser.newContext({ viewport: { width: 1120, height: 740 } });
context.setDefaultTimeout(12000);
await context.addInitScript(() => {
  const list = [["zh-CN", "Microsoft Huihui"], ["zh-TW", "Microsoft Hanhan"], ["it-IT", "Microsoft Elsa"], ["fr-FR", "Microsoft Hortense"]].map(([lang, name]) => ({ lang, name }));
  window.spoken = [];
  // Every sound effect, with what the tutor was doing when it began.
  window.sounded = [];
  window.played = []; // what was played from a file
  const play = Audio.prototype.play;
  Audio.prototype.play = function () {
    played.push(this.src);
    return play.call(this);
  };
  const createGain = AudioContext.prototype.createGain;
  AudioContext.prototype.createGain = function () {
    const mood = document.querySelector("#stage")?.className.split(" ")[1];
    if (performance.now() - (window.soundedAt ?? -100) > 50) sounded.push(mood);
    window.soundedAt = performance.now();
    return createGain.call(this);
  };
  Object.defineProperty(window, "speechSynthesis", { value: Object.assign(new EventTarget(), {
    getVoices: () => list,
    cancel() {},
    speak(u) { spoken.push([u.text, u.voice.name]); window.utterance = u; setTimeout(() => u.onstart(), 20); },
  }) });
  window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
});
await context.grantPermissions(["microphone"]);
let saying = ""; // what the recognizer hears from now on
let silence = 0;
await context.route("**/hear?*", (route) => route.fulfill({ json: route.request().postDataBuffer()?.length ? { text: saying, silence } : { text: "", silence: 0 } }));
let match = "no"; // whether what was said can be the expected word
const matched = []; // the words that were asked about
await context.route("**/matches?*", (route) => {
  matched.push(new URL(route.request().url()).searchParams.get("expected"));
  return route.fulfill({ body: match, contentType: "text/plain" });
});
const page = await context.newPage();
page.on("pageerror", (e) => problems.push(String(e)));
page.on("console", (m) => m.type() === "error" && !/500|speaking failed|listening failed|reading the tones failed/.test(m.text()) && problems.push(m.text()));
// Every picture and font must arrive.
page.on("response", (r) => r.status() === 404 && problems.push(r.url()));
const shot = async (name, p = page) => {
  // On every screen the microphone is in the middle, and nothing reaches beyond the window.
  const { mic, over, below } = await p.evaluate(() => {
    const box = document.querySelector(".mic")?.getBoundingClientRect();
    return { mic: box && Math.abs(box.left + box.width / 2 - innerWidth / 2), over: document.documentElement.scrollWidth - innerWidth, below: document.documentElement.scrollHeight - innerHeight };
  });
  assert.ok(!(mic > 2), `${name}: the microphone is ${mic} pixels off the middle`);
  assert.ok(over <= 0, `${name}: ${over} pixels too wide`);
  assert.ok(below <= 0, `${name}: ${below} pixels too long, so the window would scroll beside the page`);
  return p.screenshot({ path: `${out}/${name}.png` });
};
const tap = (name) => page.click(`[data-do="${name}"]`);
/** Chooses a situation on the first screen and starts it. */
const begin = async (id, p = page) => {
  await p.click(`.tabs [data-arg="${id === "free" ? "home" : "lessons"}"]`);
  if (id !== "free") {
    await p.click('.parts [data-arg="situations"]');
    await p.click(`.picks [data-arg="${id}"]`);
  }
  await p.click("#start");
};
const answer = async (text, p = page) => {
  if (!(await p.locator("#typed").count())) await p.click('[data-do="typing"]');
  await p.fill("#typed", text);
  await p.press("#typed", "Enter");
};

await page.goto(PAGE);
await page.waitForSelector("text=Download the language model");
await shot("1-setup");
await tap("download");
await page.waitForSelector("text=3.0 of 8.0 GB");
await shot("2-downloading");
await tap("skipVoices");
// The first questions: language, topics, minutes and level.
await page.waitForSelector("text=Hi, I'm Orby");
await page.waitForFunction(() => document.querySelector(".orb.live canvas").width > 100);
// At rest its light moves, while the face stands still.
await page.waitForTimeout(1500);
const resting = async () => [await page.locator(".orb").screenshot(), await page.locator(".face").getAttribute("style")];
const [light, place] = await resting();
await page.waitForTimeout(700);
const [later, samePlace] = await resting();
assert.ok(!light.equals(later));
assert.equal(place, samePlace);
await shot("3-welcome-language");
await page.fill("#goal", "Family in Bologna");
await tap("welcomeOn");
for (const topic of ["music", "food", "travel", "games", "books", "art"]) await page.click(`[data-arg="${topic}"]`);
await page.click('[data-arg="history"]');
await page.waitForSelector("text=Choose up to 6");
for (const topic of ["travel", "games", "books", "art"]) await page.click(`[data-arg="${topic}"]`);
await shot("3-welcome-topics");
await tap("welcomeOn");
await page.click('[data-do="minutes"][data-arg="20"]');
await shot("3-welcome-minutes");
await tap("welcomeOn");
assert.ok(await page.locator('[data-do="welcomeOn"]').isDisabled());
await page.click('[data-do="startAt"][data-arg="A1"]');
await shot("3-welcome-level");
await tap("welcomeOn");
await page.waitForSelector("text=Your plan for today");
await shot("3-home-it");
// Another language only asks for its level.
for (const id of ["fr", "zh"]) {
  await page.click(`.languages [data-arg="${id}"]`);
  await page.click('[data-do="startAt"][data-arg="A1"]');
  await tap("welcomeOn");
  await shot(`3-home-${id}`);
}
// The orb stays where it is with the longest plan, a recap to write, and nothing to tell above it.
const orbAt = () => page.evaluate(() => JSON.stringify(document.querySelector(".orb").getBoundingClientRect()));
const still = await orbAt();
await page.evaluate(() => {
  const plan = document.querySelector(".plan");
  while (plan.children.length < 5) plan.prepend(plan.firstElementChild.cloneNode(true));
  plan.after(Object.assign(document.createElement("button"), { className: "link", textContent: "Write the recap of your last conversation" }));
  document.querySelector(".notices").replaceChildren();
});
assert.equal(await orbAt(), still);
await page.setViewportSize({ width: 1280, height: 820 });
assert.ok(await page.evaluate(() => { const box = document.querySelector(".below"); return box.scrollHeight <= box.clientHeight; }), "the longest plan fits into a new window");
await page.setViewportSize({ width: 1120, height: 740 });
await shot("3-home-longest");
await page.click('.languages [data-arg="it"]');
assert.equal(await orbAt(), still);
// The menu of levels is drawn by the page, and is used as before.
await page.click("#level");
await page.hover("#level option >> nth=3");
await shot("3-home-levels");
assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("#level"), "::picker(select)").borderRadius), "28px");
const ownLevel = await page.inputValue("#level");
await page.click("#level option >> nth=3");
assert.notEqual(await page.inputValue("#level"), ownLevel);
await page.selectOption("#level", ownLevel);
await page.click('.languages [data-arg="zh"]');
assert.deepEqual(await page.locator(".plan span").allTextContents(), ["Learn: Tell about your day", "Use it: Tell about your day", (await page.locator(".plan span").allTextContents())[2]]);
await page.click('.tabs [data-arg="lessons"]');
await page.click('.parts [data-arg="situations"]');
assert.deepEqual(await page.locator("[aria-current=page]").allTextContents(), ["Learn", "Situations"]);

// The arrows go round the situations, and the orb stays where it is.
await page.evaluate(() => (window.orb = document.querySelector("#stage")));
await page.keyboard.press("ArrowLeft");
assert.equal(await page.textContent("#title"), "Tell what happened");
await page.keyboard.press("ArrowRight");
assert.equal(await page.textContent("#title"), "Random encounter");
await page.click('.start [aria-label="Next situation"]');
assert.equal(await page.textContent("#title"), "Listening practice");
await page.click('.picks [data-arg="room"]');
await page.waitForTimeout(500);
await shot("3-home-room");
assert.ok(await page.evaluate(() => orb === document.querySelector("#stage")));

assert.match(await page.textContent(".notice"), /only 20 of the language model's 49 layers/);

failNext = true;
let releaseReply;
holdReply = new Promise((resolve) => (releaseReply = resolve));
await begin("free");
await page.waitForSelector("text=out of memory");
assert.ok(await page.locator("#stage.broken").count());
await tap("retry");
// The first sentence is spoken although the reply is only half written.
await page.waitForSelector("#stage.talking");
assert.deepEqual(await page.evaluate(() => spoken), [["你好！我刚下班，饿死了。", "Microsoft Huihui"]]);
assert.equal(await page.locator(".tutor.ready").count(), 0);
releaseReply();
await page.waitForSelector("#lines > .tutor.ready");
await page.waitForSelector("#stage.talking.happy");
await page.evaluate(() => utterance.onend());
await page.waitForFunction(() => spoken.length === 2);
assert.equal(await page.evaluate(() => spoken[1][0]), "你今天吃了什么？");
await shot("4-talking");

// The learner interrupts with the space bar and pauses mid-sentence.
await page.keyboard.press("Space");
await page.waitForSelector("#stage.listening");
saying = "我吃面条昨天";
await page.waitForSelector("#live >> text=我吃面条昨天");
await shot("5-listening");
silence = 2000;
await page.waitForSelector(".fix", { timeout: 6000 }); // ends by itself after silence
assert.equal(await page.textContent(".fix .better"), "我昨天吃了面条昨天。");
assert.equal(await page.textContent(".fix del"), "昨天");
await page.waitForSelector("#stage.talking");
while (await page.evaluate(() => document.querySelector("#stage").classList.contains("talking"))) {
  await page.evaluate(() => utterance.onend());
  await page.waitForTimeout(40);
}

// The mistake is signalled only now that the tutor is silent.
await page.waitForFunction(() => sounded.length === 1);
assert.equal(await page.evaluate(() => sounded[0]), "idle");

await tap("tryFix");
await page.waitForSelector("#stage.listening");
saying = "我昨天吃面条";
await page.waitForSelector(".unit.missed");
// The model translated more than was said, so another translation was asked for.
await page.waitForSelector(".tutor.ready >> text=/^Noodles are great! Were they spicy\\?$/");
assert.equal(await page.locator("text=Yes.").count(), 0);
await page.waitForSelector("#stage.wink");
assert.equal(await page.textContent(".unit.missed"), "了");
await tap("hint");
await shot("6-correction");
// The learner hears their own voice: the answer, and the correction said again.
const played = () => page.evaluate(() => played);
await tap("hearMe");
await page.waitForFunction(() => played.length === 1);
await tap("hearTry");
await page.waitForFunction(() => played.length === 2);
assert.ok((await played()).every((url) => url.startsWith("blob:")));
// A sentence of the tutor's can be said again as well. It is not an answer, and is rewarded once.
const earlier = requests.length;
const sparks = () => page.evaluate(async () => (await import("/store.js")).state.sparks);
const had = await sparks();
saying = "面条很好辣不辣";
for (let i = 0; i < 2; i++) {
  await page.click('.keys [data-do="repeat"]');
  await page.waitForSelector("#stage.listening");
  await page.waitForSelector("#stage.idle.proud");
  await page.waitForSelector(".repeat >> text=Every word was understood.");
}
await page.waitForSelector("#earned.show");
assert.equal(await sparks(), had + 1);
assert.equal(requests.length, earlier);
await shot("6-repeat");

await tap("leave");
await page.waitForSelector("text=New cards");
await shot("7-recap");
await page.click('.tabs [data-arg="review"]');
await page.waitForSelector(".side.front >> text=noodles");
assert.doesNotMatch(await page.textContent(".deck"), /面条/); // the answer is not there yet
assert.equal(await page.locator(".review input").count(), 0); // and cannot be typed
await shot("8-review");
silence = 2000;
saying = "你好";
// An answer that may have been misheard is asked for again, once, and the card stays as it is.
match = "maybe";
await page.keyboard.press("Space");
await page.waitForSelector("text=I am not sure what I heard.");
assert.deepEqual(matched, ["面条"]);
assert.equal(await page.locator(".card.turned").count(), 0);
await shot("8-review-unsure");
// A wrong answer turns the card, which stays in the pile.
await page.keyboard.press("Space");
await page.waitForSelector(".card.turned >> text=Not yet");
await page.waitForTimeout(700);
await shot("8-review-wrong");
match = "no";
// A phrase that seems wrong rests, until it is put back in the settings.
await tap("reportPhrase");
await page.waitForSelector("text=Nothing due");
await page.click('.tabs [data-arg="settings"]');
await page.waitForSelector("text=Reported phrases");
await shot("8-reported");
await tap("putBack");
assert.equal(await page.locator("text=Reported phrases").count(), 0);
await page.click('.tabs [data-arg="review"]');
saying = "你好";
await page.keyboard.press("Space");
await page.waitForSelector("text=I am not sure", { timeout: 500 }).then(() => assert.fail(), () => {});
await page.waitForSelector(".card.turned >> text=Not yet");
saying = "面条"; // repeating it does not count
await page.keyboard.press("Space");
await page.waitForSelector("text=Every word was understood.");
await tap("nextCard");
// The recognizer writes another character that sounds the same.
saying = "面迢";
await page.keyboard.press("Space");
await page.waitForSelector(".card.turned >> text=Right");
await page.waitForTimeout(700);
await shot("8-review-right");
assert.doesNotMatch(await page.textContent("#back"), /another way/); // it is the same word
await page.keyboard.press("Enter"); // Next has the focus
await page.waitForSelector("text=Nothing due");
// What was earned buys a look for the orb, which stays after leaving the shop. Trying on does not.
await page.evaluate(async () => ((await import("/store.js")).state.sparks = 160));
const look = () => page.evaluate(() => [document.documentElement.dataset.around, document.querySelectorAll("#stage .worn").length, getComputedStyle(document.documentElement).getPropertyValue("--pixels")]);
await page.click('.tabs [data-arg="home"]');
await page.click('[data-arg="shop"]');
await page.click('[data-arg="crown"]');
assert.deepEqual(await look(), ["crown", 2, "#f4f9ff"]);
assert.ok(await page.isDisabled('[data-do="buy"]'));
await page.waitForSelector("text=440 sparks more to go.");
await shot("8-shop");
assert.equal(await page.locator(".items.wear .portrait").count(), 6);
// A light colours the app too, only for as long as it is tried on.
const accent = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--lit").trim());
const usual = await accent();
await page.click('[data-arg="ocean"]');
assert.equal(await accent(), "#14bec8");
await page.click('[data-arg="mint"]');
assert.equal(await accent(), usual);
assert.deepEqual(await look(), ["", 0, "#8ff5c8"]);
await tap("buy");
await page.waitForSelector('[data-arg="mint"] >> text=On');
await page.click('[data-arg="headphones"]');
await page.click('.tabs [data-arg="home"]');
assert.deepEqual(await look(), ["", 0, "#8ff5c8"]);
assert.equal(await page.textContent("#sparks"), "80");
const { sparks: rest, owned } = await fetch(`${PAGE}/data`).then((r) => r.json());
assert.deepEqual([rest, owned], [80, ["mint"]]);
await page.click('.tabs [data-arg="progress"]');
await shot("9-progress");
await page.click('.tabs [data-arg="settings"]');
await page.click('.languages [data-arg="it"]');
assert.equal(await page.inputValue("#voice"), "Microsoft Elsa");
// What is drawn anew stays where it was scrolled to.
await page.evaluate(() => (document.querySelector(".page").scrollTop = 200));
await page.evaluate(() => document.querySelector('.languages [aria-pressed="true"]').click());
assert.equal(await page.evaluate(() => document.querySelector(".page").scrollTop), 200);
// The lights behind the screens move, stay dim, and can be turned off.
const glow = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(function look() {
  const copy = document.createElement("canvas");
  [copy.width, copy.height] = [56, 37];
  const pen = copy.getContext("2d");
  pen.drawImage(document.querySelector("#lights"), 0, 0, 56, 37);
  const all = [...pen.getImageData(0, 0, 56, 37).data].filter((_, i) => i % 4 < 3);
  Math.max(...all) ? done(all) : requestAnimationFrame(look);
})));
const early = await glow();
await page.waitForTimeout(1500);
const late = await glow();
assert.ok(early.some((x, i) => Math.abs(x - late[i]) > 1));
assert.ok(Math.max(...late) < 130, `the lights are as bright as ${Math.max(...late)}`);
await page.uncheck("#lights-on");
assert.ok(await page.locator("#lights").isHidden());
await page.check("#lights-on");
assert.ok(await page.locator("#lights").isVisible());
await page.uncheck("#motion");
assert.equal(await page.evaluate(() => sounded.some((mood) => mood === "talking" || mood === "listening")), false);
await page.click('.tabs [data-arg="home"]');
assert.equal(await page.locator(".orb canvas").count(), 0);
await page.click('.tabs [data-arg="settings"]');
await page.check("#motion");
await page.waitForSelector("text=Only 20 of the language model's 49 layers");
await page.waitForSelector("text=40 tokens a second");
await context.grantPermissions(["clipboard-read", "clipboard-write"]);
await tap("report");
await page.waitForSelector("text=Report copied");
assert.match(await page.evaluate(() => navigator.clipboard.readText()), /20\/49 layers[\s\S]*offloaded 20\/49/);
await shot("10-settings");

const saved = JSON.parse(readFileSync(join(home, "Orbish", "data.json"), "utf8"));
assert.deepEqual(saved.memory.facts, ["Likes noodles."]);
assert.deepEqual(saved.memory.talks.map((t) => [t.id, t.memory]), [["zh", "The learner told the tutor about <noodles>."]]);
assert.equal(saved.memory.begun.length, 1);
assert.deepEqual(saved.languages.zh.sessions.map((s) => s.kind), ["talk", "review"]);
turn = 0;
await page.reload();
await tap("skipVoices");
await page.click('.languages [data-arg="zh"]');
await begin("order");
await page.waitForSelector("#lines > .tutor.ready");
const chats = requests.filter((r) => r.format && !r.format.properties.english);
// A stranger at a lunch counter knows nothing about the learner, Orby does.
assert.doesNotMatch(chats.at(-1).messages[0].content, /Likes noodles/);
await tap("leave");
turn = 0;
await begin("free");
await page.waitForSelector("#lines > .tutor.ready");
assert.match(requests.at(-1).messages[0].content, /Likes noodles[\s\S]*earlier today: The learner told the tutor about <noodles>[\s\S]*cook on Saturday/);
await tap("leave");
// What Orby remembers can be added to, put right and forgotten.
await page.click('.tabs [data-arg="progress"]');
await page.waitForSelector("#memory >> text=You told Orby about <noodles>.");
await page.fill('[data-submit="addFact"] input', "Has a <dog>");
await page.press('[data-submit="addFact"] input', "Enter");
await page.click('[data-do="changeFact"][data-arg="0"]');
await shot("15-memory");
// What the learner did stands right under what Orby remembers.
assert.equal(await page.evaluate(() => document.querySelector("#memory + .pane h2").textContent), "What you did");
await page.fill("#fact", "Likes soup.");
await page.press("#fact", "Enter");
const memory = () => page.evaluate(async () => (await import("/store.js")).state.memory);
assert.deepEqual((await memory()).facts, ["Likes soup.", "Has a <dog>"]);
for (const what of ["facts 1", "ahead 0", "talks 0"]) await page.click(`[data-do="forget"][data-arg="${what}"]`);
assert.deepEqual(await memory().then((m) => [m.facts, m.ahead, m.talks]), [["Likes soup."], [], []]);
await begin("order");
await page.waitForSelector("#lines > .tutor.ready");
// The check starts exactly like the turn before it, so the model need not reread.
const at = chats.findIndex((r) => r.format.properties.better);
assert.deepEqual(chats[at].messages.slice(0, -1), chats[at - 1].messages.slice(0, -1));
assert.ok(requests.every((r) => r.origin === undefined));

// A random encounter can be exchanged, is played as it was told, and reaches the recap.
await tap("leave");
turn = 0;
await begin("surprise");
await page.waitForSelector("text=The Wrong Suitcase");
await shot("13-encounter");
await tap("another");
await page.waitForSelector("text=One <Umbrella>");
await tap("meet");
await page.waitForSelector("#lines > .tutor.ready");
assert.match(requests.at(-1).messages[0].content, /It pours at the bus stop[\s\S]*a shy student/);
await answer("我吃了面条");
await page.waitForSelector("text=面条很好");
// The first aim is reached early, which brings the complication and not yet the end.
await page.waitForSelector("#lines > .tutor.ready:last-child");
assert.equal(await page.locator("#stage.proud").count(), 0);
turn = 1;
await answer("我们一起走吧");
await page.waitForSelector("#aim >> text=Find another way home.");
await page.waitForFunction(() => document.querySelectorAll(".tutor.ready").length === 3);
await shot("14-complication");
const sprung = requests.filter((r) => r.format?.properties.reply).at(-1).messages.at(-1).content;
assert.match(sprung, /^我们一起走吧\n[\s\S]*The last bus has gone/);
// The note does not reach the correction or the recap.
assert.doesNotMatch(requests.filter((r) => r.format?.properties.better).at(-1).messages.at(-1).content, /last bus/);
assert.equal(await page.locator("#stage.proud").count(), 0);
turn = 1;
await answer("我叫出租车");
await page.waitForSelector("#stage.proud"); // now the aim is reached
await shot("14-aim-reached");
await tap("leave");
await page.waitForSelector("text=New cards");
await page.waitForSelector("text=You shared an <umbrella> and promised to call");
assert.match(requests.at(-1).messages[1].content, /Scene: One <Umbrella>/);
assert.doesNotMatch(requests.at(-1).messages[1].content, /last bus/);

// That person can be met again, and remembers.
await page.click('.tabs [data-arg="progress"]');
await shot("16-people");
await tap("meetAgain");
await page.waitForSelector("text=/You meet .+ again/");
await shot("17-meet-again");
assert.match(requests.at(-1).messages[1].content, /What happened before: The learner shared an <umbrella>/);
turn = 0;
await tap("meet");
await page.waitForSelector("#lines > .tutor.ready");
assert.match(requests.at(-1).messages[0].content, /met the learner before[\s\S]*promised to call/);
await tap("leave");

// A mistake is practised: first the learner's own sentence, then new ones.
await page.click('.tabs [data-arg="progress"]');
await tap("practiseThis");
await page.waitForSelector("text=1 of 5");
await shot("18-practise-own");
await page.fill("#exercise", "我吃面条昨天");
await page.press("#exercise", "Enter");
await page.waitForSelector(".fix .better");
await shot("19-practise-wrong");
await tap("repeatExercise");
await page.waitForSelector("#stage.listening");
saying = "我昨天吃了面条";
await page.waitForSelector(".fix >> text=Right");
await page.keyboard.press("Enter"); // Next has the focus
await page.waitForSelector("text=I bought tea yesterday.");
await shot("20-practise-new");
for (const [said, verdict] of [["我昨天买茶了", "Right"], ["她今天来", "Right"], ["我们昨天在家吃了饭", "Right"], ["我明天工作", "Right"]]) {
  await page.fill("#exercise", said);
  await page.press("#exercise", "Enter");
  await page.waitForSelector(`.fix >> text=${verdict}`);
  await tap("nextExercise");
}
await page.waitForSelector("text=4 of 5 right");
await page.waitForSelector("text=Passed 1 of 3 times");
await shot("21-practised");
await tap("useIt");
await page.waitForSelector("text=Your aim");
assert.match(requests.at(-1).messages[1].content, /To practise: Time word after the verb/);
await tap("go");
assert.equal(await page.locator('.plan >> text=Practise:').count(), 0); // done today
await page.click('.tabs [data-arg="progress"]');
await tap("practiseThis");
await page.waitForSelector("text=1 of 5");
await tap("go");

// In listening practice the words stay hidden until they are written down or answered.
turn = 0;
await begin("listening");
await page.waitForSelector(".heard");
assert.doesNotMatch(await page.textContent("#lines"), /你好|starving|Nǐ hǎo/);
await shot("22-listening-hidden");
await page.fill("#heard", "ni hao wo gang xiaban ni jintian chi le shenme");
await page.press("#heard", "Enter");
await page.waitForSelector(".dictation");
assert.deepEqual(await page.locator(".dictation .missed").allTextContents(), ["è", "sǐ", "le"]);
await shot("23-listening-written");
await answer("我吃了面条");
await page.waitForSelector(".unread");
await page.waitForSelector(".heard");
assert.match(await page.textContent("#lines"), /你好/);
// The button says what it will do, and does it at once, also to a line that has been read.
const hideButton = () => page.textContent('[data-do="hide"]');
const shownLines = () => page.evaluate(() => document.querySelector("#lines").innerText);
assert.equal(await hideButton(), "Show text");
await tap("hide");
assert.match(await shownLines(), /面条很好/);
assert.equal(await hideButton(), "Hide text");
await tap("hide");
assert.doesNotMatch(await shownLines(), /面条很好|Miàntiáo|Noodles are great/);
assert.equal(await hideButton(), "Show text");
await shot("23-text-hidden");
await tap("history");
assert.doesNotMatch(await shownLines(), /你好|面条很好/);
await tap("history");
await page.click('[data-do="reveal"] >> visible=true');
assert.match(await shownLines(), /面条很好/);
assert.equal(await hideButton(), "Hide text");
await tap("hide");
assert.doesNotMatch(await shownLines(), /面条很好/);
await tap("hide");
assert.match(await shownLines(), /面条很好/);
// The translation has a button of its own.
await tap("translations");
assert.doesNotMatch(await shownLines(), /Noodles are great/);
await tap("translations");
assert.match(await shownLines(), /Noodles are great/);
await tap("leave");
await page.waitForSelector("text=New cards");
await page.click('.tabs [data-arg="home"]');
await shot("24-home");

// The tutors' own voices: offered when missing, then used instead of those in Windows.
let voices = "missing";
const asked = [];
const wav = Buffer.alloc(44 + 8000);
wav.write("RIFF"); wav.writeUInt32LE(36 + 8000, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16);
[1, 1].forEach((v, i) => wav.writeUInt16LE(v, 20 + 2 * i)); wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28);
wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(8000, 40);
let voiceFails = false;
const hearing = { it: "ready", fr: "ready", zh: "ready" };
let hearingFails = false;
await context.route("**/status", (route) => route.fulfill({ json: { ollama: "running", voices, hearing } }));
await context.route("**/voices", (route) => {
  voices = "ready";
  return route.fulfill({ body: '{"digest":"a","total":5e8,"completed":2e8}\n' });
});
await context.route("**/speak", (route) => {
  const ask = route.request().postDataJSON();
  asked.push(ask);
  if (voiceFails) return route.fulfill({ status: 500 });
  return ask.text ? route.fulfill({ body: wav, contentType: "audio/wav" }) : route.fulfill({ status: 204 });
});
turn = 0;
await page.reload();
await page.waitForSelector("text=Download Orby's voices");
await shot("12-voices");
await tap("downloadVoices");
await page.click('.languages [data-arg="zh"]');
await begin("free");
await page.waitForSelector("#stage.talking");
await page.waitForSelector("#stage.idle");
assert.deepEqual(asked.filter((a) => a.text).map((a) => a.text), ["你好！我刚下班，饿死了。", "你今天吃了什么？"]);
assert.deepEqual(await page.evaluate(() => spoken), []); // the own voice is preferred
await page.click('[data-do="replay"]');
await page.waitForSelector("#stage.talking");
saying = "";
await page.keyboard.press("Space");
await page.waitForSelector("#stage.listening");
await page.keyboard.press("Space");
await page.waitForSelector("#stage.idle");
voiceFails = true;
await page.click('[data-do="replay"]');
await page.waitForFunction(() => spoken.length > 0); // falls back to Windows
await tap("leave");

// Speech is recognized on this PC once that is downloaded, from the microphone's own sound.
for (const id of Object.keys(hearing)) hearing[id] = "missing";
await context.route("**/hearing", (route) => {
  const { language } = route.request().postDataJSON();
  for (const id of language === "zh" ? ["zh"] : ["it", "fr"]) hearing[id] = "ready";
  return route.fulfill({ body: '{"digest":"hearing","total":163000000,"completed":80000000}\n' });
});
const heard = [];
const heardIn = new Set();
let heardText = "我吃了面条";
await context.route("**/hear?*", (route) => {
  heardIn.add(new URL(route.request().url()).searchParams.get("language"));
  const size = route.request().postDataBuffer()?.length ?? 0;
  if (size) heard.push(size);
  if (hearingFails) return route.fulfill({ status: 500 });
  return route.fulfill({ json: { text: size ? heardText : "", silence: heard.length < 4 ? 100 : 1600 } });
});
await page.reload();
await page.waitForSelector(".notice >> text=Orbish cannot hear Chinese yet");
await shot("15-chinese-listening");
turn = 0;
await begin("free");
await page.waitForSelector("#typed"); // without a recognizer there is no microphone to press
assert.equal(await page.locator(".mic").count(), 0);
await tap("leave");
await page.click('.tabs [data-arg="home"]');
await tap("downloadHearing");
await page.waitForSelector(".languages");
assert.equal(await page.locator(".notice >> text=Download listening").count(), 0);
turn = 0;
await begin("free");
await page.waitForSelector("#lines > .tutor.ready");
await page.keyboard.press("Space");
await page.waitForSelector("#live >> text=我吃了面条");
await page.waitForSelector("text=面条很好"); // ends by itself after silence
assert.equal(heard.length, 4);
assert.deepEqual([...heardIn], ["zh"]);
assert.ok(heard.every((size, i) => i === 0 || size > heard[i - 1]), "each recording holds all of the answer so far");
await page.waitForSelector("#lines > .tutor.ready");

// The tones are drawn for a correction that is said again, and for a sentence that needed none.
const toned = [];
let tonesFail = false;
await context.route("**/tones?*", (route) => {
  if (tonesFail) return route.fulfill({ status: 500 });
  const sentence = new URL(route.request().url()).searchParams.get("sentence");
  toned.push([sentence, route.request().postDataBuffer().length > 0]);
  const fall = Array.from({ length: 12 }, (_, i) => 6 - i);
  const syllables = [["我", "wǒ", 3], ["昨", "zuó", 2], ["天", "tiān", 1], ["吃", "chī", 1], ["了", "le", 5], ["面", "miàn", 4], ["条", "tiáo", 2]]
    .map(([text, pinyin, tone], i) => ({ text, pinyin, tone, own: i === 2 ? null : fall, model: fall.toReversed() }));
  return route.fulfill({ json: { spoken: true, syllables } });
});
await page.waitForSelector(".fix");
await tap("tryFix");
await page.waitForSelector(".fix .tones >> text=not heard");
assert.equal(await page.locator(".tones li").count(), 7);
await page.locator(".tones").scrollIntoViewIfNeeded();
await shot("16-tones");
heardText = "我昨天吃了面条";
turn = 1;
await page.keyboard.press("Space");
await page.click("text=Compare my tones");
await page.waitForSelector(".mine + .tones");
assert.deepEqual(toned, [["我昨天吃了面条。", true], ["我昨天吃了面条", true]]);
tonesFail = true;
// The correction is no longer on screen: earlier lines come back when asked for.
assert.equal(await page.locator('[data-do="tryFix"]').isVisible(), false);
await tap("history");
await tap("tryFix");
await page.waitForSelector("text=The tones could not be read");
await page.waitForSelector("#stage.idle");
hearingFails = true;
await page.keyboard.press("Space");
await page.waitForSelector("text=Listening on this PC failed");
hearingFails = false;
await tap("leave");
await page.click('.tabs [data-arg="home"]');
await page.click('.languages [data-arg="fr"]');
await page.click(".notice >> text=Download listening for this PC, 490 MB");
await page.waitForSelector(".languages");
await page.click('.languages [data-arg="it"]'); // one download serves both
assert.equal(await page.locator(".notice >> text=Download listening").count(), 0);

// The map of lessons: what is below the level is open, the rest unlocks in order.
await page.click('.tabs [data-arg="lessons"]');
const lit = (name) => page.locator(`.node.${name}`).count();
const [done, open] = [await lit("done"), await lit("open")];
assert.equal(done, 0);
assert.equal(open, 8 + 2 + 1); // the eight of A0, its two topics, and the first of A1
await page.click('.node[data-arg="A1-family"]');
await page.waitForSelector("#lesson >> text=Finish Tell about your day to unlock it.");
await page.click('.node[data-arg="A1-day"]');
await page.waitForTimeout(300);
await shot("25-lessons");

// The map slides with the mouse, and a pull does not choose the lesson below it.
const slid = () => page.evaluate(() => document.querySelector("#map").scrollLeft);
const start = await slid();
const spot = await page.locator('.node[data-arg="A1-family"]').boundingBox();
await page.mouse.move(spot.x + 20, spot.y + 20);
await page.mouse.down();
await page.mouse.move(spot.x - 180, spot.y + 20, { steps: 5 });
await page.mouse.up();
assert.equal(await slid(), start + 200);
assert.equal(await page.getAttribute(".node[aria-pressed=true]", "data-arg"), "A1-day");
await page.mouse.wheel(0, 150);
await page.waitForFunction((x) => document.querySelector("#map").scrollLeft === x, start + 350);
await page.click('.node[data-arg="A1-family"]');
assert.equal(await page.getAttribute(".node[aria-pressed=true]", "data-arg"), "A1-family");
await page.click('.node[data-arg="A1-day"]');

// A lesson: hear and repeat, recall from memory, then use the phrases.
await page.click("#lesson .primary");
await page.waitForSelector("text=New phrase 1 of 5");
heardText = "mi alzo alle sei";
await page.click(".mic");
await page.waitForSelector(".unit.missed");
assert.equal(await page.textContent(".unit.missed"), "sette");
await shot("26-lesson-learn");
for (let i = 0; i < 5; i++) await tap("quizOn");
const DAY = { "I get up at seven.": "Mi alzo alle sette.", "Then I have breakfast.": "poi faccio colazione", "I start work at nine.": "comincio a lavorare alle nove", "In the evening I cook at home.": "la sera cucino a casa", "I often go to bed late.": "vado spesso a letto tardi" };
const recall = async (text) => {
  await page.fill("#exercise", text);
  await page.press("#exercise", "Enter");
};
for (let left = 5; left > 0; left--) {
  const english = await page.textContent("h1.ask");
  if (english === "I get up at seven." && left > 0) {
    // The mistake is only pointed to at first.
    await recall("mi alzo alle sei");
    await page.waitForSelector("text=Not yet. Put the marked words right.");
    assert.equal(await page.textContent(".fix .off"), "sei");
    assert.doesNotMatch(await page.textContent("#quiz"), /sette/);
    await shot("27-lesson-try-again");
    await recall("mi alzo alle sei");
    await page.waitForSelector("text=It comes back at the end.");
    await shot("28-lesson-shown");
  } else {
    await recall(DAY[english]);
    await page.waitForSelector(".fix >> text=Right");
  }
  await tap("quizOn");
}
// Whoever speaks reaches the microphone with the space bar, right after Next.
heardText = "mi alzo alle sette";
await page.evaluate(() => document.activeElement.blur());
await page.keyboard.press("Space");
await page.waitForSelector(".fix >> text=Right");
await tap("quizOn");
await page.waitForSelector("text=4 of 5 recalled at the first try");
await shot("29-lesson-use");

// In the situation, a mistake is put right by the learner first.
turn = 0;
await page.click("#quiz .primary");
await page.waitForSelector("#lines > .tutor.ready");
const told = requests.at(-1).messages[0].content;
assert.match(told, /You play a new flatmate[\s\S]*Mi alzo alle sette\. \/ Poi faccio colazione/);
assert.match(told, /You are Orby, 58/);
CHECK.better = "Ieri sono andato a casa.";
await answer("ieri ho andato a casa");
await page.waitForSelector("text=Not yet. Put the marked words right.");
assert.doesNotMatch(await page.textContent(".fix"), /sono/);
await shot("30-lesson-fix-first");
heardText = "ieri sono andato a casa";
await tap("tryFix");
await page.waitForSelector("text=Every word was understood.");
await page.waitForSelector("text=You did it. Press End to finish the lesson.");
await tap("leave");
await page.waitForSelector("text=Talk about your people");
await shot("31-lesson-complete");
await page.click("text=To the lessons");
assert.equal(await lit("done"), 1);
await page.click('.tabs [data-arg="home"]');
assert.equal(await page.locator(".plan .done").count(), 2);
await shot("32-home-plan-done");

// A lesson about an interest is written by the model. If the tutor misses that the aim is reached, the recap says so.
await page.click('.tabs [data-arg="lessons"]');
await page.click('.node[data-arg="A0-topic-music"]');
await page.click("#lesson .primary");
await page.waitForSelector("text=Suono la chitarra.");
assert.match(requests.at(-1).messages[1].content, /The topic: music/);
for (let i = 0; i < 5; i++) await tap("quizOn");
const MUSIC = { ...DAY, ...Object.fromEntries(PHRASES.phrases.map((x) => [x.english, x.answer])) };
for (let i = 0; i < 6; i++) { // one is from the lesson before
  await recall(MUSIC[await page.textContent("h1.ask")]);
  await page.waitForSelector(".fix >> text=Right");
  await tap("quizOn");
}
turn = 0;
await page.click("#quiz .primary");
await page.waitForSelector("#lines > .tutor.ready");
await answer("suono la chitarra");
await page.waitForSelector(".fix");
TURNS[1].scene_done = false;
await tap("leave");
await page.waitForSelector("text=/Lesson|Almost/");

// The level test ends when a level is too hard, and only suggests the result.
await page.click('.tabs [data-arg="lessons"]');
await tap("levelTest");
for (let i = 0; i < 2; i++) {
  await tap("pass");
}
await page.waitForSelector("text=Complete beginner. You begin with the first lesson.");
await page.click('[data-do="startAt"][data-arg="A2"]');
await shot("33-level-test");
await tap("acceptLevel");
await page.waitForSelector("#map");
assert.equal(await page.inputValue("#lessonLevel"), "A2");
await page.click('.tabs [data-arg="home"]');
assert.equal(await page.inputValue("#level"), "A1"); // free talking keeps its own level

// A story: heard with the text hidden, read along, told again, and its words kept.
await page.click('.languages [data-arg="it"]');
await page.click('.tabs [data-arg="lessons"]');
await page.click('.parts [data-arg="stories"]');
assert.equal(await page.inputValue("#storyLevel"), "A1");
assert.equal(await page.locator(".picks button").count(), 12);
await shot("34-stories");
await page.selectOption("#storyLevel", "A0");
await page.click('.picks [data-arg="A0-books"]');
const heardFrom = await page.evaluate(() => spoken.length);
await tap("story");
await page.waitForSelector("#stage.talking");
await page.waitForSelector(".unread");
assert.match(await page.textContent(".unread"), /^[o\s.,!?]+$/); // only its shape
await shot("35-story-listen");
// The space bar stops the story and goes on from the same sentence.
await page.evaluate(() => utterance.onend());
await page.waitForFunction((n) => spoken.length === n + 2, heardFrom);
await page.waitForTimeout(100); // until it is heard
await page.keyboard.press("Space");
await page.waitForSelector("#live >> text=Paused");
await page.keyboard.press("Space");
await page.waitForFunction((n) => spoken.length === n + 3, heardFrom);
assert.equal(await page.evaluate((n) => spoken[n + 2][0], heardFrom), await page.evaluate((n) => spoken[n + 1][0], heardFrom));
const toTheEnd = async (p = page) => {
  while (!(await p.locator("#next.primary").count())) {
    await p.evaluate(() => utterance.onend());
    await p.waitForTimeout(40);
  }
};
await toTheEnd();
await page.waitForSelector("text=Now hear it once more, with the text.");
await page.click("#next");
await page.waitForSelector('.passage [aria-current="true"]');
await page.waitForSelector("#stage.talking");
await shot("36-story-read");
await page.click(".passage button >> nth=1"); // from a sentence on
await page.waitForSelector('.passage button:nth-child(2)[aria-current="true"]');
await toTheEnd();
await page.click("#next");
await page.waitForSelector("text=Tell the story in your own words");
await shot("37-story-tell");
silence = 0;
saying = "la nonna guarda";
await context.route("**/hear?*", (route) => route.fulfill({ json: route.request().postDataBuffer()?.length ? { text: saying, silence } : { text: "", silence: 0 } }));
await page.keyboard.press("Space");
await page.waitForSelector("#live >> text=la nonna guarda");
silence = 3000;
await page.waitForSelector(".told >> text=la nonna guarda");
// It goes on listening by itself. Silence means that the learner is stuck.
saying = "";
silence = 0;
await tap("helpStory");
await page.waitForSelector("text=Che cosa succede dopo?");
await shot("38-story-help");
await page.evaluate(() => utterance.onend());
await tap("typeStory");
await page.fill("#typed", "lei prendere il libro");
await page.press("#typed", "Enter");
await page.waitForSelector(".told >> text=lei prendere il libro");
await tap("storyTold");
await page.waitForSelector("text=3 of 5 parts told");
assert.equal(await page.locator(".amended").count(), 1);
await page.waitForSelector("text=You told how it <began>.");
const cardsBefore = await page.evaluate(async () => (await import("/store.js")).lang().cards.length);
await page.click(".keepers button >> nth=0"); // known already
await page.waitForTimeout(700);
await shot("39-story-after");
await page.click("text=Keep 4 cards and finish");
await page.waitForSelector("text=1 of 12 told at this level");
assert.equal(await page.evaluate(async () => (await import("/store.js")).lang().cards.length), cardsBefore + 4);
assert.ok(await page.evaluate(async () => (await import("/store.js")).lang().cards.slice(-4).every((c) => c.due > Date.now())));

const small = await context.newPage();
await small.setViewportSize({ width: 420, height: 700 });
await small.emulateMedia({ colorScheme: "dark" });
await small.goto(PAGE);
await small.waitForSelector("#start");
await shot("11-narrow-dark", small);
// An answer given while the reply is still being written waits for it.
turn = 0;
holdReply = new Promise((resolve) => (releaseReply = resolve));
await small.click('.languages [data-arg="zh"]');
await begin("free", small);
await small.waitForSelector("#stage.talking");
await answer("我吃了面条", small);
await small.waitForSelector("#stage.thinking");
const before = requests.length;
await small.waitForTimeout(200);
assert.equal(requests.length, before);
releaseReply();
await small.waitForSelector("text=面条很好");
const answered = requests.slice(before).find((r) => r.format?.properties.reply);
assert.deepEqual(answered.messages.slice(-2).map((m) => m.role), ["assistant", "user"]);

// The same story in Chinese, on a narrow window, with pinyin.
await small.click('[data-do="leave"]');
await small.click('.tabs [data-arg="lessons"]');
await small.click('.parts [data-arg="stories"]');
await small.selectOption("#storyLevel", "B2");
await shot("40-stories-narrow", small);
await small.click('[data-do="story"]');
await small.click('[data-do="storyStep"][data-arg="read"]');
await small.waitForSelector(".gloss .pinyin");
await small.waitForSelector("#stage.talking");
await shot("41-story-narrow", small);

// Orbish is closed during a conversation, which is kept with its correction.
const FILE = join(home, "Orbish", "data.json");
const COPIES = join(home, "Orbish", "copies");
const onDisk = () => JSON.parse(readFileSync(FILE, "utf8"));
const zh = () => onDisk().languages.zh;
const until = async (holds, what) => {
  for (let i = 0; i < 60; i++) {
    if (holds()) return;
    await page.waitForTimeout(100);
  }
  assert.fail(what);
};
/** Waits for every change so far to be on the disk. */
const allSaved = () => page.evaluate(async () => (await import("/store.js")).save());
const talkOnce = async () => {
  turn = 0;
  await begin("order");
  await page.waitForSelector("#lines > .tutor.ready");
  await answer("我吃面条昨天");
  await until(() => zh().ongoing?.turns.length === 3 && zh().ongoing.turns[1].fix, "the conversation is saved as it goes");
  await allSaved();
};
const started = async () => {
  await page.waitForSelector('[data-do="skipVoices"], .tabs');
  if (await page.locator('[data-do="skipVoices"]').count()) await tap("skipVoices");
  await page.waitForSelector(".tabs");
};
const restart = async () => {
  await page.reload();
  await started();
};
for (const p of [page, small]) assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scroll");
await small.close();
await restart();
await page.click('.languages [data-arg="zh"]');
await allSaved(); // or the count may be of what the other window left
const talks = zh().sessions.length;
await talkOnce();
await restart();
await page.waitForSelector("text=It was kept, and its recap is waiting");
await shot("42-recovered");
await until(() => zh().ongoing === null && zh().unwritten.length === 1 && zh().sessions.length === talks + 1, "it counts once");
// The recap of the next one fails, and neither is lost.
await talkOnce();
failNext = true;
await tap("leave");
await page.waitForSelector("text=No recap yet");
await page.click('[data-arg="home"]');
await page.click("text=Write a recap, 2 are waiting");
await page.waitForSelector("text=New cards");
await page.click('[data-arg="home"]');
await page.click("text=Write the recap of your last conversation");
await page.waitForSelector("text=New cards");
await until(() => !zh().unwritten.length && zh().sessions.slice(talks).every((s) => s.summary), "both recaps are written");
// A second conversation ends while the first recap is being written.
let releaseRecap;
holdRecap = new Promise((resolve) => (releaseRecap = resolve));
for (let i = 0; i < 2; i++) {
  await talkOnce();
  await tap("leave");
  await page.waitForSelector("text=Writing your recap");
  if (i) break;
  await page.click('[data-arg="home"]');
}
await allSaved();
assert.equal(zh().unwritten.length, 2);
releaseRecap();
await page.waitForSelector("text=New cards");
await until(() => !zh().unwritten.length && zh().sessions.length === talks + 4 && zh().sessions.slice(talks).every((s) => s.summary), "both recaps are written, one after the other");

// The last day is copied before the first change of a day, and can be brought back.
const yesterday = new Date(Date.now() - 864e5);
await allSaved();
const { sparks: then } = onDisk();
utimesSync(FILE, yesterday, yesterday);
await page.evaluate(async () => {
  const store = await import("/store.js");
  store.state.sparks += 1000;
  await store.save();
});
const [daily] = readdirSync(COPIES);
assert.match(daily, /^\d{4}-\d\d-\d\d\.json$/);
assert.equal(JSON.parse(readFileSync(join(COPIES, daily), "utf8")).sparks, then);
await page.click('[data-arg="home"]');
await page.click('.tabs [data-arg="settings"]');
await page.waitForSelector("text=End of");
await page.locator("#copies").scrollIntoViewIfNeeded();
await shot("43-copies");
const [download] = await Promise.all([page.waitForEvent("download"), tap("backup")]);
const backup = await download.path();
assert.match(download.suggestedFilename(), /^orbish-backup-.*\.json$/);
assert.equal(JSON.parse(readFileSync(backup, "utf8")).sparks, then + 1000);
await tap("useCopy");
await page.waitForSelector("text=Restored.");
assert.equal(onDisk().sparks, then);
await page.waitForSelector("text=Before you last restored");
await page.setInputFiles("#backup", { name: "x.json", mimeType: "application/json", buffer: Buffer.from("{}") });
await page.waitForSelector("text=Nothing was changed.");
assert.equal(onDisk().sparks, then);
await page.setInputFiles("#backup", { name: "x.json", mimeType: "application/json", buffer: readFileSync(backup) });
await until(() => onDisk().sparks === then + 1000, "a backup file is restored");
// No other file can be read this way.
for (const name of ["../data.json", "..%2Fdata.json", "x"]) assert.equal(await fetch(`${PAGE}/copy?name=${name}`).then((r) => r.status), 404);

// A damaged file is set aside, and a copy takes its place.
writeFileSync(FILE, "{half");
await page.reload();
await page.waitForSelector("text=Your data could not be read");
await page.waitForSelector("text=End of");
await shot("44-damaged");
await page.locator('[data-do="useCopy"]').last().click();
await started();
assert.equal(onDisk().sparks, then);
const damaged = readdirSync(COPIES).find((name) => name.startsWith("damaged-"));
assert.equal(readFileSync(join(COPIES, damaged), "utf8"), "{half");

// Erasing takes the copies too.
await page.click('.tabs [data-arg="settings"]');
await tap("erase");
await tap("erase");
await until(() => !existsSync(COPIES), "the copies are erased");
assert.equal(onDisk().languages.zh.sessions.length, 0);
assert.deepEqual(onDisk().memory, { facts: [], talks: [], ahead: [], begun: [] });

assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scroll");
assert.deepEqual(problems, []);
await browser.close();
app.kill();
ollama.close();
console.log("Screen checks passed");
