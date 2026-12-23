import assert from "node:assert/strict";
import { test } from "node:test";
import { explainCell } from "../lib/korpora/learner";
import places from "../data/learner/places.json";
import phrases from "../data/learner/combinations.json";
import particles from "../data/learner/cmavo.json";
import roots from "../data/learner/gismu.json";

test("the reader covers the formal inventory and all standard particles", () => {
  assert.equal(Object.keys(roots).length, 1346);
  assert.equal(Object.keys(particles).length, 598);
  for (const [word, meaning] of Object.entries({ ...particles, ...roots })) {
    assert.ok(meaning.trim());
    assert.doesNotMatch(meaning, /[<>|₀-₉]|\bx\d|\b[A-Z] extends/);
    assert.deepEqual(explainCell(word), [{ word, meaning }]);
  }
  assert.equal(roots.klama.split("...").length - 1, 5);
  assert.match(roots.badri, /event or proposition/);
});

test("CLL chapter 20, LE example preserves order and repetitions", () => {
  const entries = explainCell("le gerku cu klama le zdani");
  assert.deepEqual(
    entries.map((e) => e.word),
    ["le", "gerku", "cu", "klama", "le", "zdani"],
  );
  assert.match(entries[2].meaning, /main relation/);
  assert.equal(entries[3].meaning, "... goes to ... from ... by route ... using ...");
});

test("pauses, accents, apostrophes, names, compounds and unknown words", () => {
  const entries = explainCell(".iJe mi djica lenu la .alis. cu KLAma .i ko’a viska le ricfoi .ui");
  assert.deepEqual(
    entries.filter((e) => e.combination).map((e) => e.word),
    ["i Je", "le nu"],
  );
  const words = entries.filter((e) => !e.combination);
  assert.deepEqual(
    words.map((e) => e.word),
    [
      "i",
      "Je",
      "mi",
      "djica",
      "le",
      "nu",
      "la",
      "alis",
      "cu",
      "KLAma",
      "i",
      "ko’a",
      "viska",
      "le",
      "ricfoi",
      "ui",
    ],
  );
  assert.equal(words[7].meaning, "name");
  assert.equal(words[9].meaning, roots.klama);
  assert.equal(words[11].meaning, particles["ko'a"]);
  assert.match(words[14].meaning, /forest/);
  assert.equal(explainCell("kláma")[0].meaning, roots.klama);
  assert.equal(explainCell("zzzzza")[0].meaning, "No entry yet");
  assert.deepEqual(explainCell(" ... "), []);
});

test("foreign quotations stay in order without spurious Lojban glosses", () => {
  const entries = explainCell("la'o gy. Lewis Carroll .gy. finti");
  assert.equal(entries[1].meaning, "quotation marker");
  assert.equal(entries[2].meaning, "part of the quoted text");
  assert.equal(entries[4].meaning, "quotation marker");
  assert.equal(entries[5].meaning, roots.finti);
});

test("written topic boundaries follow CLL 19.3, including joined forms", () => {
  const [two] = explainCell("ni'o ni’o");
  const [three, back] = explainCell("ni'oni'oni'o no'ino'i");
  assert.equal(explainCell("ni'o ni'o ni'oni'oni'o")[0].count, 5);
  assert.equal(two.count, 2);
  assert.match(two.meaning, /stay in effect/);
  assert.equal(three.count, 3);
  assert.match(three.meaning, /all reset/);
  assert.match(back.meaning, /broader topic/);
});

test("repeats collapse locally and still contribute to the meaning", () => {
  const entries = explainCell("mi MI tavla mi pa pa pa pu pu");
  assert.deepEqual(
    entries.map((e) => e.word),
    ["mi", "tavla", "mi", "pa", "pu"],
  );
  assert.equal(entries[0].count, 2);
  assert.equal(entries[3].meaning, "111");
  assert.match(entries[4].meaning, /already/);
  assert.equal(explainCell("zo ni'o ni'o").length, 3);
});

test("longest combinations come first, with no matches inside foreign quotations", () => {
  const entries = explainCell("mi viska le se go'i .i zoi gy. le nu .gy. .ijenai mi puzu");
  assert.deepEqual(
    entries.slice(0, 4).map((e) => e.word),
    ["le se go'i", "i je nai", "pu zu", "mi"],
  );
});

test("each listed combination is recognized before its parts", () => {
  for (const [phrase, meaning] of Object.entries(phrases)) {
    assert.equal(explainCell(phrase)[0].meaning, meaning, phrase);
  }
});

test("a y-hyphen keeps compounds intact even without a dictionary entry", () => {
  const words = (text: string, slug = "") =>
    explainCell(text, slug).filter((entry) => !entry.combination);
  for (const word of ["pacyzu'e", "pácyzu’e", "pacyzuhe"]) {
    const entries = words(word);
    assert.deepEqual(entries.map((entry) => entry.word), [word]);
    assert.match(entries[0].meaning, /sins by doing/);
  }
  // CLL §4.6 example. All three of pa, ty and ta'a have glosses.
  assert.deepEqual(words("patyta'a").map((entry) => entry.word), ["patyta'a"]);
  assert.deepEqual(words("pacuzy'e").map((entry) => entry.word), ["pacuzy'e"]);
  assert.deepEqual(words("pa cy zu'e").map((entry) => entry.word), ["pa", "cy", "zu'e"]);
  assert.deepEqual(words("byky bybu").map((entry) => entry.word), ["by", "ky", "by", "bu"]);
  assert.deepEqual(words("daxiny").map((entry) => entry.word), ["da", "xi", "ny"]);
  assert.match(words("dotybau")[0].meaning, /German/);
  assert.match(words("tizyji'o", "texts/kalevala")[0].meaning, /bench/);
});

test("SE readings name the original place and retain both words", () => {
  for (const [prefix, meaning] of [
    ["se", "destination"],
    ["te", "starting point"],
    ["ve", "route"],
    ["xe", "means of travel"],
  ]) {
    const entries = explainCell(prefix + " klama");
    assert.equal(entries[0].meaning, meaning);
    assert.deepEqual(entries.slice(1).map((entry) => entry.word), [prefix, "klama"]);
  }
  assert.equal(explainCell("le se vóksa")[0].meaning, "having a voice");
  assert.equal(explainCell("te lisri")[0].meaning, "storyteller");
  assert.equal(explainCell("se pilno")[0].meaning, "tool");
  assert.equal(explainCell("te pilno")[0].meaning, "purpose");
  assert.ok(!explainCell("zo se voksa").some((entry) => entry.combination));
  assert.ok(!explainCell("zoi gy. se voksa .gy.").some((entry) => entry.combination));
});

test("place readings cover the learner roots without inventing places", () => {
  const keys = new Map(Object.entries(places));
  for (const [word, definition] of Object.entries(roots)) {
    const arity = definition.split("...").length - 1;
    ["se", "te", "ve", "xe"].forEach((prefix, index) => {
      const phrase = prefix + " " + word;
      assert.equal(keys.has(phrase), index + 2 <= arity, phrase);
    });
  }
  for (const [phrase, meaning] of keys) {
    assert.ok(meaning.trim(), phrase);
    assert.equal(explainCell(phrase)[0].meaning, meaning, phrase);
  }
});
