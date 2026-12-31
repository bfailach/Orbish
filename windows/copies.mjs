// Keeps the learning data safe: it is written so that a crash or a power cut never
// leaves half a file, and there is a copy for each of the last days on which Orbish was used.

import { copyFile, mkdir, open, readdir, readFile, rename, rm, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { localDay } from "./web/days.js";

const DAYS = 7; // copies to keep
const DAILY = /^\d{4}-\d{2}-\d{2}\.json$/;
const BEFORE = "before.json"; // what was there before the last restoring

const folderOf = (file) => join(dirname(file), "copies");

/** Puts `text` in the place of a file, once all of it is on the disk. */
export async function replace(file, text) {
  const beside = await open(`${file}.new`, "w");
  try {
    await beside.writeFile(text);
    await beside.sync();
  } finally {
    await beside.close();
  }
  await rename(`${file}.new`, file);
}

const isWhole = async (file) => {
  try {
    JSON.parse(await readFile(file, "utf8"));
    return true;
  } catch {
    return false;
  }
};

async function copy(file, name) {
  const to = join(folderOf(file), name);
  await mkdir(folderOf(file), { recursive: true });
  await copyFile(file, `${to}.new`);
  await rename(`${to}.new`, to);
}

/**
 * Call it before the file is written. If that happens for the first time today, the file still
 * is as the last day left it, and is copied under the date of that day.
 */
export async function keepDay(file, now = Date.now()) {
  const written = await stat(file).catch(() => null);
  if (!written || localDay(written.mtimeMs) === localDay(now) || !(await isWhole(file))) return;
  await copy(file, `${localDay(written.mtimeMs)}.json`);
  const old = (await readdir(folderOf(file))).filter((name) => DAILY.test(name)).sort().slice(0, -DAYS);
  for (const name of old) await rm(join(folderOf(file), name));
}

/** Call it before other data takes the place of the file. A damaged file is kept too, but not offered. */
export async function setAside(file, now = Date.now()) {
  if (!(await stat(file).catch(() => null))) return;
  await copy(file, (await isWhole(file)) ? BEFORE : `damaged-${now}.json`);
}

/** The copies that can be restored, newest first: { name, day }. The one from before the last restoring has no day. */
export async function list(file) {
  const names = await readdir(folderOf(file)).catch(() => []);
  const daily = names.filter((name) => DAILY.test(name)).sort().reverse().map((name) => ({ name, day: name.slice(0, 10) }));
  return [...(names.includes(BEFORE) ? [{ name: BEFORE }] : []), ...daily];
}

/** The contents of a copy, or undefined if there is none of that name. */
export async function read(file, name) {
  if (name !== BEFORE && !DAILY.test(name)) return undefined;
  return readFile(join(folderOf(file), name)).catch(() => undefined);
}

export const erase = (file) => rm(folderOf(file), { recursive: true, force: true });
