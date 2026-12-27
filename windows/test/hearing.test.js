import test from "node:test";
import assert from "node:assert/strict";
import { hintFor, isForeign, vocabulary } from "../hearing.mjs";

test("Italian or French in another alphabet is not taken for speech that was understood", () => {
  assert.ok(isForeign("документу", "it"));
  assert.ok(isForeign("un документ", "fr"));
  assert.ok(!isForeign("Perché no? È già l'una, 18 €.", "it"));
  assert.ok(!isForeign("Où est l’œuvre, s'il te plaît ?", "fr"));
  assert.ok(!isForeign("我吃了面条", "zh"));
});

test("a hint is cut at its punctuation, and begins with a capital or not", () => {
  assert.equal(hintFor("Oui."), "Oui :8/oui :8");
  assert.equal(hintFor("Senza zucchero, grazie."), "Senza zucchero :8/senza zucchero :8/grazie :8/Grazie :8");
  assert.equal(hintFor("Où est l’œuvre ?"), "Où est l'œuvre :8/où est l'œuvre :8");
});

test("longer pieces are preferred, and a piece may contain a space", () => {
  assert.equal(vocabulary("▁O 7\n▁Oui 8\n  9\n"), "▁O\t-19.6\n▁Oui\t-18.4\n \t-19.9\n");
});
