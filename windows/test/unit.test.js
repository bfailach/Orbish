import test from "node:test";
import assert from "node:assert/strict";
import * as store from "../web/store.js";
import { amend, caught, compare, sameWords } from "../web/compare.js";
import { halves, letters } from "../web/poster.js";
import { complicationNote, judge, matches, partialField, partialReply, recent, systemPrompt } from "../web/tutor.js";
import { emptyMemory } from "../web/memory.js";
import { FEELINGS, mark, stage } from "../web/stage.js";
import { SCENES } from "../web/languages.js";
import { ingredients, whoReturns } from "../web/encounters.js";
import { addExercises, isOver, isPassed, newDrill, nextExercise, setVerdict } from "../web/drill.js";
import { wav } from "../voices.mjs";
import { placement } from "../placement.mjs";

// voice.js asks for the voices in Windows as soon as it is loaded.
globalThis.speechSynthesis = Object.assign(new EventTarget(), {
  getVoices: () => [["fr-FR", "Microsoft Hortense"], ["it_IT", "Microsoft Elsa"]].map(([lang, name]) => ({ lang, name })),
});
const voice = await import("../web/voice.js");

test("a reply is readable at every cut of the stream", () => {
  const said = 'Dit "où"\n你好 \\ fin';
  const full = JSON.stringify({ reply: said, pinyin: "" }).replace("ù", "\\u00f9");
  for (let i = 0; i <= full.length; i++) {
    const field = partialField(full.slice(0, i), "reply");
    if (field?.complete) assert.equal(field.value, said);
    else if (field) assert.ok(said.startsWith(field.value));
  }
  assert.equal(partialField(full, "reply").complete, true);
});

test("comparison marks only the missing words", () => {
  const marks = (t, h, id) => compare(t, h, id).filter((u) => !u.heard).map((u) => u.text);
  assert.deepEqual(marks("Vorrei un caffè, per favore.", "vorrei caffè per favore", "it"), ["un"]);
  assert.deepEqual(marks("J’ai mangé à l’école.", "j'ai mangé à l'école", "fr"), []);
  assert.deepEqual(marks("我想喝咖啡。", "我要喝咖啡", "zh"), ["想"]);
});

test("only the words that a correction changes are out of focus", () => {
  const off = (said, better, id) => mark(said, compare(said, better, id)).map((p) => (p.off ? `[${p.text}]` : p.text)).join("");
  assert.equal(off("Ieri ho andato al mercato.", "Ieri sono andato al mercato.", "it"), "Ieri [ho] andato al mercato.");
  assert.equal(off("我有两个猫，个个可爱。", "我有两只猫，个个可爱。", "zh"), "我有两[个]猫，个个可爱。");
  assert.equal(off("Un café, un thé", "Un café, du thé", "fr"), "Un café, [un] thé");
  assert.equal(off("我吃面条昨天", "我昨天吃面条", "zh"), "我吃面条[昨天]");
  assert.equal(off("我买苹果", "我买了苹果", "zh"), "我买苹果");
});

test("a correction is one line, with the mistake before what replaces it", () => {
  const show = (...args) => amend(...args)?.map(({ kind, text }) => ({ out: `[-${text}]`, in: `[+${text}]`, kept: text })[kind]).join("");
  assert.equal(show("Ieri ho andato al mercato.", "Ieri sono andato al mercato.", "it"), "Ieri [-ho] [+sono] andato al mercato.");
  assert.equal(show("je vais au marché demain matin", "Demain, je vais au marché.", "fr"), "[+Demain], je vais au marché [-demain matin].");
  assert.equal(show("我吃面条昨天", "我昨天吃了面条。", "zh"), "我[+昨天]吃[+了]面条[-昨天]。");
  assert.equal(show("ciao", "Ieri sono andato al mercato.", "it"), undefined);
});

test("a title is cut into halves that stand on both sides of the orb", () => {
  assert.deepEqual(halves("Order lunch"), ["Order", "lunch"]);
  assert.deepEqual(halves("Bargain at the market"), ["Bargain at", "the market"]);
  assert.deepEqual(halves("Downloading"), ["Downloading", ""]);
  assert.deepEqual(halves("正在写你的总结"), ["正在写", "你的总结"]);
  assert.deepEqual(halves("Combien de temps par jour\u00a0?"), ["Combien de", "temps par jour\u00a0?"]);
  assert.equal(letters("lunch"), 5);
  assert.equal(letters("the market"), 6);
});

test("punctuation, capitals and accents are not mistakes, words are", () => {
  assert.ok(sameWords("ciao come stai", "Ciao, come stai?", "it"));
  assert.ok(sameWords("ou est la gare", "Où est la gare ?", "fr"));
  assert.ok(!sameWords("ho andato", "sono andato", "it"));
  assert.ok(!sameWords("我有两个本书", "我有两本书。", "zh"));
});

test("a long conversation keeps its newest lines and starts with the learner", () => {
  const all = Array.from({ length: 101 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: String(i) }));
  for (let n = 1; n <= 101; n += 2) {
    const kept = recent(all.slice(0, n));
    assert.equal(kept[0].role, "user");
    assert.equal(kept.at(-1).content, String(n - 1));
    assert.ok(kept.length <= 41);
  }
});

test("cards come back later when known and at once when not", () => {
  const l = { cards: [], reported: [] };
  const now = new Date(2026, 11, 25, 22).getTime();
  store.addCards(l, [{ front: "ciao" }, { front: "ciao" }, { front: "" }], now);
  assert.equal(l.cards.length, 1);
  store.gradeCard(l.cards[0], true, now);
  assert.equal(store.localDay(l.cards[0].due), "2026-12-26");
  assert.equal(store.dueCards(l, now).length, 0);
  store.gradeCard(l.cards[0], false, now);
  assert.equal(store.dueCards(l, now).length, 1);
});

test("streak survives until the end of the next day", () => {
  const at = (d) => ({ at: new Date(2026, 11, d, 12).getTime(), minutes: 5 });
  store.state.languages.it.sessions = [at(22), at(24)];
  store.state.languages.zh.sessions = [at(23)];
  assert.equal(store.streak(new Date(2026, 11, 25, 9).getTime()), 3);
  assert.equal(store.streak(new Date(2026, 11, 26, 9).getTime()), 0);
});

test("the prompt carries memory, and pinyin only for Chinese", () => {
  const memory = { ...emptyMemory(), facts: ["Has a dog."] };
  const p = { level: "A1", goal: "work", focus: "past tense", facts: memory.facts, memory, unwritten: [], mistakes: [] };
  assert.match(systemPrompt("zh", p, SCENES[0]), /simplified characters[\s\S]*Has a dog/);
  // Somebody the tutor only plays cannot know it.
  assert.doesNotMatch(systemPrompt("zh", p, SCENES[1]), /Has a dog/);
  assert.doesNotMatch(systemPrompt("fr", p, SCENES[0]), /pinyin/);
});

test("every feeling has its own face, and an unknown one is calm", () => {
  const drawn = FEELINGS.map((face) => stage("idle", face).replace(face, ""));
  assert.equal(new Set(drawn).size, FEELINGS.length);
  assert.ok(drawn.every((html) => !html.includes("NaN")));
  assert.equal(stage("idle", "constructor"), stage("idle", "calm"));
});

test("a random encounter is told to the tutor, and its ingredients do not repeat", () => {
  const p = { level: "A1", goal: "", focus: "", facts: [], mistakes: [] };
  const scene = { id: "random", title: "Wrong Bag", situation: "You have the wrong bag.", role: "a tired cyclist", goal: "Swap the bags." };
  assert.match(systemPrompt("it", p, scene), /You have the wrong bag[\s\S]*a tired cyclist[\s\S]*Swap the bags/);
  assert.equal(new Set(Array.from({ length: 30 }, () => ingredients("it").where)).size, 30);
});

test("a person met before is remembered, a new one gets a name not yet met", () => {
  const p = { level: "A1", goal: "", focus: "articles", facts: [], mistakes: [] };
  const person = { name: "Viola", role: "a baker", met: [{ memory: "The learner promised to return the umbrella." }] };
  const scene = { id: "random", situation: "S.", role: "a baker", goal: "G.", person, complication: "The shop closes.", newGoal: "Find another way.", practise: "gender of nouns" };
  const prompt = systemPrompt("it", p, scene);
  assert.match(prompt, /You play Viola, a baker[\s\S]*promised to return the umbrella[\s\S]*practise this[^\n]*gender of nouns/);
  assert.doesNotMatch(prompt, /The shop closes|Find another way/);
  assert.match(complicationNote(scene), /The shop closes[\s\S]*Find another way/);
  const names = Array.from({ length: 200 }, () => ingredients("it").name);
  const [one, ...rest] = new Set(names);
  assert.ok(Array.from({ length: 50 }, () => ingredients("it", rest).name).every((name) => !rest.includes(name)));
});

test("people return sometimes, and the one met last only if there is nobody else", () => {
  const [a, b] = [{ name: "a", met: [{ at: 1 }, { at: 9 }] }, { name: "b", met: [{ at: 5 }] }];
  assert.equal(whoReturns([], () => 0), null);
  assert.equal(whoReturns([a, b], () => 0.9), null);
  assert.equal(whoReturns([a, b], () => 0.39), b);
  assert.equal(whoReturns([a], () => 0), a);
});

test("a mistake is put right by three practices on days when it is due", () => {
  const now = new Date(2026, 11, 25, 12).getTime();
  const day = 86_400_000;
  const target = { mistakes: [{ pattern: "Auxiliary", said: "ho andato", better: "sono andato" }], settled: [] };
  const grade = (passed, at) => store.gradeMistake(target, { pattern: "auxiliary", better: "x" }, passed, "it", at);
  assert.equal(grade(true, now).passed, 1);
  assert.equal(store.dueMistakes(target, now).length, 0);
  assert.equal(grade(true, now).counted, false);
  store.updateMistakes(target, [{ pattern: "Essere with movement", said: "ho andato", better: "Sono andato." }, { pattern: "New", said: "a", better: "b" }], "it");
  assert.equal(target.mistakes[0].passed, 1);
  assert.equal(target.mistakes[1].passed, undefined);
  target.mistakes[0].pattern = "Auxiliary";
  assert.equal(grade(true, now + day).passed, 2);
  assert.equal(grade(false, now + 5 * day).passed, 0);
  for (const days of [5, 6, 9]) grade(true, now + days * day);
  assert.deepEqual(target.mistakes.map((m) => m.pattern), ["New"]);
  assert.equal(target.settled[0].better, "Sono andato.");
});

test("only the first try at a sentence counts, and an unusable record is left out", () => {
  const mistake = { pattern: "p", said: "ho andato", better: "sono andato" };
  assert.equal(newDrill({ ...mistake, better: "Ho andato!" }, "it").items.length, 0);
  const d = newDrill(mistake, "it");
  assert.equal(addExercises(d, [{ answer: "Sono andato." }, { answer: "Sei andata" }], "it"), false);
  assert.ok(addExercises(d, ["uno", "due", "tre", "quattro"].map((answer) => ({ answer })), "it"));
  setVerdict(d, { right: false });
  setVerdict(d, { right: true });
  for (let i = 0; i < 4; i++) {
    nextExercise(d);
    setVerdict(d, { right: true });
  }
  nextExercise(d);
  assert.ok(isOver(d) && isPassed(d));
  assert.equal(d.right, 4);
});

test("what was heard may be written without accents, and Mandarin in pinyin", () => {
  const missed = (...args) => caught(...args).filter((u) => !u.heard).map((u) => u.text);
  assert.deepEqual(missed("Perché non sei venuto?", undefined, "perche sei venuto", "it"), ["non"]);
  assert.deepEqual(missed("你今天吃了什么？", "Nǐ jīntiān chī le shénme?", "ni jin tian chile", "zh"), ["shénme"]);
  assert.deepEqual(missed("你今天吃了什么？", "", "你今天吃什么", "zh"), ["了"]);
  assert.deepEqual(missed("去旅行", "Qù lǚxíng", "qu luxing", "zh"), []);
});

test("a recap that waited in an older version still waits", () => {
  const before = store.exportData();
  store.importData(JSON.stringify({ version: 1, languages: { fr: { pending: { at: 5, sceneId: "order", turns: [] } } } }));
  assert.deepEqual(store.state.languages.fr.unwritten, [{ at: 5, sceneId: "order", turns: [] }]);
  assert.deepEqual(store.state.languages.it.unwritten, []);
  store.importData(store.exportData());
  assert.equal(store.state.languages.fr.unwritten.length, 1);
  store.importData(before);
});

test("a damaged backup changes nothing", () => {
  const before = store.exportData();
  assert.throws(() => store.importData("{}"));
  assert.throws(() => store.importData("nonsense"));
  for (const wrong of [{ languages: { it: { mistakes: 5 } } }, { languages: { zh: { cards: {} } } }, { languages: { fr: { lessons: [] } } }, { languages: {}, topics: "music" }, { languages: {}, memory: { facts: null } }]) {
    assert.throws(() => store.importData(JSON.stringify({ version: 1, ...wrong })), /damaged/, JSON.stringify(wrong));
    assert.equal(store.exportData(), before);
  }
  assert.equal(store.exportData(), before);
});

test("the tutor's own voice comes first, then those in Windows", () => {
  voice.useOwnVoices(true);
  assert.deepEqual(voice.voiceNames("it"), [voice.OWN, "Microsoft Elsa"]);
});

test("sentences that are known are spoken together, up to a length that every voice manages", () => {
  assert.equal(voice.together(["Ciao! Come stai? ", "Io bene. ", "E tu?"], 0), 3);
  assert.equal(voice.together(["a".repeat(100), "b".repeat(70), "c".repeat(70)], 0), 2);
  assert.equal(voice.together(["a".repeat(500), "b"], 0), 1);
  assert.equal(voice.together(["你".repeat(40), "好".repeat(30)], 0), 1);
});

test("the mouth follows the loudness of the voice", () => {
  const rate = 16000;
  const file = wav(Float32Array.from({ length: rate }, (_, i) => (i < rate / 2 ? 0 : 0.5 * Math.sin(i))), rate);
  const player = { currentTime: 0.2 };
  const open = voice.loudness(new Uint8Array(file).buffer, player);
  assert.equal(open(), 0);
  player.currentTime = 0.7;
  assert.ok(open() > 0.9);
  player.currentTime = 5;
  assert.equal(open(), 0);
});

test("a reply is cut into the same phrases however it arrives", () => {
  const text = "Ciao! Come stai oggi? Io sono stanca... Ho lavorato fino a tardi. E tu?";
  assert.deepEqual(voice.phrases(text), ["Ciao! Come stai oggi? ", "Io sono stanca... ", "Ho lavorato fino a tardi. E tu?"]);
  const spoken = [];
  let taken = 0;
  for (let end = 1; end <= text.length; end++) {
    for (const part of voice.phrases(text.slice(taken, end), false)) {
      spoken.push(part);
      taken += part.length;
    }
  }
  spoken.push(...voice.phrases(text.slice(taken)));
  assert.equal(spoken.join(""), text);
  assert.equal(spoken[0], "Ciao! Come stai oggi? ");
});

test("the log tells where the main model runs, not its helper", () => {
  const load = (main) => `srv    load_model: loading model 'a'\r\nload_tensors: offloaded ${main}/49 layers to GPU\r\nload_tensors: offloaded 5/5 layers to GPU\r\n`;
  assert.deepEqual(placement(load(49) + load(20)).layers, [20, 49]);
  assert.deepEqual(placement(load(20) + load(49)).layers, [49, 49]);
  assert.equal(placement("").layers, null);
});

test("a French ending that sounds the same is not a mistake in a word on its own", async () => {
  const said = await judge({ id: "fr", exercise: { english: "to book", answer: "réserver" }, said: "Réservé." });
  assert.equal(said.right, true);
  assert.equal(said.better, "réserver");
});

test("an answer that was misheard is right, or asked for again, and the recognizer is not asked in vain", async () => {
  const exercise = { english: "tea", answer: "Tè" };
  const model = async () => new Response(JSON.stringify({ message: { content: JSON.stringify({ better: "T", why: "", fits: false }) }, done: true, done_reason: "stop" }) + "\n");
  const judged = async (said, match) => {
    global.fetch = model;
    const { right, unsure } = await judge({ id: "it", model: "m", exercise, said, match });
    return [right, unsure];
  };
  assert.deepEqual(await judged("T.", async () => "yes"), [true, undefined]);
  assert.deepEqual(await judged("T.", async () => "maybe"), [false, true]);
  assert.deepEqual(await judged("T.", async () => "no"), [false, false]);
  assert.deepEqual(await judged("T.", undefined), [false, false]); // typed
  assert.deepEqual(await judged("te", () => assert.fail()), [true, undefined]);
});

test("a translation that says more or less than the tutor is noticed", () => {
  assert.ok(!matches("J'habite près du vieux port.", "I live near the old port. Do you like the sea?"));
  assert.ok(!matches("Je travaille sur le bateau. Tu aimes Marseille ?", "I work on the boat. Do you like Marseille? Yes."));
  assert.ok(!matches("Ciao! Dove abiti?", "Hi!"));
  assert.ok(matches("Je travaille sur le bateau. Tu aimes Marseille ?", "I work on the boat. Do you like Marseille?"));
  assert.ok(matches("Ciao... Come stai?", "Hi... How are you?"));
  assert.ok(matches("你好！我刚下班，饿死了。你今天吃了什么？", "Hi! I just got off work and I'm starving. What did you eat today?"));
  assert.ok(matches("Costa 3.50 euro. Va bene?", "It costs 3.50 euros. Is that all right?"));
  assert.ok(matches("Il a dit « Non ! » hier.", "He said \"No!\" yesterday."));
});

test("the question follows the reply, and is not said twice", () => {
  const read = (reply, question) => partialReply(JSON.stringify({ reply, question, feeling: "calm" }));
  assert.deepEqual(read("J'habite ici.", "Et toi ?"), { value: "J'habite ici. Et toi ?", complete: true });
  assert.deepEqual(read("我住在成都。", "你呢？"), { value: "我住在成都。你呢？", complete: true });
  assert.equal(read("Ciao! Come stai?", "Come stai?").value, "Ciao! Come stai?");
  assert.equal(read("A domani!", "").value, "A domani!");
  // While it arrives, nothing that was shown is taken back.
  const full = JSON.stringify({ reply: "Ciao! Come stai?", question: "Come stai?" });
  let last = "";
  for (let i = 0; i <= full.length; i++) {
    const { value } = partialReply(full.slice(0, i)) ?? { value: "" };
    assert.ok(value.startsWith(last));
    last = value;
  }
});
