import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as copies from "../copies.mjs";

const DAY = 864e5;
const noon = new Date(2026, 11, 1, 12).getTime();
const newFile = () => join(mkdtempSync(join(tmpdir(), "orbish-copies-")), "data.json");
/** Saves `text` as Orbish does, `day` days after the first. */
async function save(file, text, day) {
  await copies.keepDay(file, noon + day * DAY);
  await copies.replace(file, text);
  utimesSync(file, new Date(noon + day * DAY), new Date(noon + day * DAY));
}
const read = async (file, name) => String(await copies.read(file, name));

test("each day is copied as it ended, and the last seven stay", async () => {
  const file = newFile();
  for (let day = 0; day < 10; day++) {
    await save(file, `"${day} early"`, day);
    await save(file, `"${day} late"`, day);
  }
  const kept = await copies.list(file);
  assert.deepEqual(kept.map((x) => x.day), ["09", "08", "07", "06", "05", "04", "03"].map((d) => `2026-12-${d}`));
  assert.equal(await read(file, kept[0].name), '"8 late"');
  assert.equal(readFileSync(file, "utf8"), '"9 late"');
});

test("a damaged file never takes the place of a good copy", async () => {
  const file = newFile();
  await copies.setAside(file); // there is nothing yet
  await save(file, '"good"', 0);
  await save(file, '"later"', 1);
  writeFileSync(file, "{half");
  utimesSync(file, new Date(noon), new Date(noon));
  await copies.keepDay(file, noon + 2 * DAY);
  await copies.setAside(file, 5);
  assert.equal(await read(file, "2026-12-01.json"), '"good"');
  assert.deepEqual((await copies.list(file)).map((x) => x.name), ["2026-12-01.json"]);
  assert.ok(readdirSync(join(file, "..", "copies")).includes("damaged-5.json"));
  assert.equal(await copies.read(file, "damaged-5.json"), undefined);
  assert.equal(await copies.read(file, "../data.json"), undefined);
  await copies.erase(file);
  assert.deepEqual(await copies.list(file), []);
});
