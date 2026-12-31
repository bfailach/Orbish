import test from "node:test";
import assert from "node:assert/strict";
import * as store from "../web/store.js";
import { EARN, KINDS, accents, buy, earn, find, itemsOf, look, owns, portrait, rewardDay, stillTables, wear, whenEarned } from "../web/shop.js";

globalThis.speechSynthesis = Object.assign(new EventTarget(), { getVoices: () => [{}] });
const { spokenPart } = await import("../web/voice.js");

globalThis.fetch = async () => ({ ok: true }); // the data file

test("the orb that everybody knows is free, and things are only worn once they are owned", () => {
  store.reset();
  assert.deepEqual(Object.values(look()).map((x) => x.id), ["dawn", "ice", "nothing"]);
  for (const kind of Object.keys(KINDS)) assert.deepEqual(itemsOf(kind).filter(owns).length, 1);
  wear(find("crown"));
  assert.equal(look().wear.id, "nothing");
  store.state.look.wear = "crown"; // as in a backup that was changed by hand
  assert.equal(look().wear.id, "nothing");
  assert.equal(look(find("crown")).wear.id, "crown"); // tried on
  assert.equal(look(find("crown")).light.id, "dawn");
});

test("money is earned by learning and spent once for each thing", () => {
  store.reset();
  const seen = [];
  whenEarned((n) => seen.push(n));
  assert.equal(buy(find("mint")), false);
  while (store.state.sparks < 100) earn("aim");
  assert.equal(seen[0], EARN.aim);
  assert.equal(buy(find("mint")), true);
  assert.equal(store.state.sparks, 20);
  assert.equal(look().face.id, "mint");
  assert.equal(buy(find("mint")), true); // it is owned already
  assert.equal(store.state.sparks, 20);
});

test("the daily minutes are rewarded once a day", () => {
  store.reset();
  const now = new Date(2026, 5, 10, 12).getTime();
  const { sessions } = store.lang();
  store.state.minutes = 15;
  sessions.push({ at: now, minutes: 10 });
  rewardDay(now);
  assert.equal(store.state.sparks, 0);
  sessions.push({ at: now, minutes: 6 });
  rewardDay(now);
  rewardDay(now + 1000);
  assert.equal(store.state.sparks, EARN.day);
  rewardDay(now + 86_400_000);
  assert.equal(store.state.sparks, EARN.day);
});

test("every light gives the still picture its colours", () => {
  for (const light of itemsOf("light")) {
    for (const table of stillTables(light)) {
      const values = table.split(" ").map(Number);
      assert.equal(values.length, 41);
      assert.ok(values.every((x) => x >= 0 && x <= 1));
    }
  }
});

test("a bought light colours the app, and dawn leaves it as it is", () => {
  const [dawn, ...others] = itemsOf("light").map(accents);
  assert.ok(Object.values(dawn).every((color) => color === null)); // which takes away those of another light
  for (const light of others) {
    assert.deepEqual(Object.keys(light), Object.keys(dawn));
    assert.ok(Object.values(light).every((color) => color && !color.includes("undefined")));
  }
});

test("everything to wear has a picture of its own", () => {
  const pictures = itemsOf("wear").map((item) => portrait(item, look()).replaceAll(`p-${item.id}`, ""));
  assert.equal(new Set(pictures).size, pictures.length);
  assert.doesNotMatch(pictures.join(""), /NaN|undefined/);
});

test("a recording is played without the silence around the words", () => {
  const rate = 16000;
  const samples = new Int16Array(rate * 5).map((_, i) => (i > 2 * rate && i < 3 * rate ? 9000 * Math.sin(i / 5) : 40 * Math.sin(i)));
  const seconds = spokenPart(samples).length / rate;
  assert.ok(seconds > 1.3 && seconds < 1.7, String(seconds));
});
