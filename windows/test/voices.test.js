import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fetchModel, prepare, trim, wav } from "../voices.mjs";

// A tar.bz2 with pack/a.txt and pack/lib/b.txt, holding "a" and "b".
const packed = Buffer.from("QlpoOTFBWSZTWeapx08AAJF7gMmAAAJAAf2AEQB4LF5ACAggAHISpGmhiANNA9TagkiU/VBtTTNTTyjJg41LgdAFavCSEYYfyhcFC8mdw8MJA4DKc83bEgFAwItaQjzOKDGNYJOW7EmDj6hMa33YRCzx7igopQUxLhjA/F3JFOFCQ5qnHTw=", "base64");

test("a voice is unpacked only when its checksum is right", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "orbish-voices-"));
  await prepare(folder);
  const server = createServer((_, response) => response.end(packed));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}`;

  await assert.rejects(fetchModel({ name: "test", sum: "wrong" }, url, () => {}), /unexpected contents/);
  assert.ok(!existsSync(join(folder, "test")));

  let done = 0;
  await fetchModel({ name: "test", sum: createHash("sha256").update(packed).digest("hex") }, url, (n) => (done = n));
  assert.equal(done, packed.length);
  assert.equal(readFileSync(join(folder, "test", "a.txt"), "utf8"), "a");
  assert.equal(readFileSync(join(folder, "test", "lib", "b.txt"), "utf8"), "b");
  assert.deepEqual(readdirSync(folder), ["test"]);
});

test("a download that is stopped leaves nothing behind", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "orbish-voices-"));
  await prepare(folder);
  const stopped = new AbortController();
  const server = createServer((_, response) => response.write(packed, () => setTimeout(() => stopped.abort(), 50)));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => (server.closeAllConnections(), server.close()));
  await assert.rejects(fetchModel({ name: "test", sum: "any" }, `http://127.0.0.1:${server.address().port}`, () => {}, stopped.signal));
  assert.deepEqual(readdirSync(folder), []);
});

test("a WAV file holds the samples it was given", () => {
  const file = wav(Float32Array.of(0, 1, -2), 24000);
  assert.equal(file.length, 50);
  assert.equal(file.readUInt32LE(24), 24000);
  assert.deepEqual([44, 46, 48].map((at) => file.readInt16LE(at)), [0, 32767, -32767]);
});

test("the silence around the words is cut, and a sentence keeps its pause", () => {
  const sound = new Float32Array(3000); // three seconds, with words in the middle one
  sound.fill(0.5, 1000, 2000);
  assert.equal(trim(sound, 1000).length, 50 + 1000 + 300);
  assert.equal(trim(sound.subarray(980, 2100), 1000).length, 20 + 1000 + 100);
  assert.equal(trim(new Float32Array(500), 1000).length, 500);
});
