import assert from "node:assert/strict";
import { test } from "node:test";
import usage from "../data/learner/usage.json";
import {
  buildKorporaReader,
  getCorpusTranslationLanguages,
  listKorporaBasenames,
  loadProcessedCorpus,
} from "../lib/korpora/corpusCore";
import { explainCell } from "../lib/korpora/learner";

function loadReader(slug: string) {
  const data = loadProcessedCorpus(slug);
  assert.ok(data);
  return buildKorporaReader(data, "glico");
}

test("Kalevala has a meaning for every word in all 344 verses", () => {
  const reader = loadReader("kalevala");
  const verses = reader.rows.filter((row) => "cells" in row);
  assert.equal(verses.length, 344);
  for (const row of verses) {
    const entries = explainCell(String(row.cells[0]), reader.slug);
    assert.ok(entries.length);
    for (const entry of entries)
      assert.notEqual(
        entry.meaning,
        "No entry yet",
        row.verse + " " + entry.word,
      );
  }
  const horizon = verses.find((row) => row.verse === "146");
  assert.deepEqual(horizon?.cells.slice(0, 3), [
    ".i ca limna vi ro tankoi",
    "and swam along every edge of the sky.",
    "Uipi kaikki ilman rannat,",
  ]);
  assert.match(explainCell("tankoi")[0].meaning, /horizon/);
  assert.match(explainCell("xaskoi")[0].meaning, /shore of sea/);
  assert.match(explainCell("xulkoi", reader.slug)[0].meaning, /smooth shore/);
});

test("keep local readings, general entries and experimental vocabulary distinct", () => {
  const poem = "texts/kalevala";
  assert.match(explainCell("sagbe'i", poem)[0].meaning, /brings a song/);
  assert.equal(explainCell("sagbe'i", poem)[0].note, "in this text");
  assert.equal(
    explainCell("sagbe'i", "texts/forest-nymph")[0].meaning,
    "No entry yet",
  );
  assert.match(explainCell("cpizda")[0].meaning, /nest/);
  assert.equal(explainCell("kanpe")[0].note, "experimental");
  assert.equal(
    explainCell("zo'oi Tatoeba")[1].meaning,
    "the quoted foreign word",
  );
  assert.equal(explainCell("la'oi Coke")[1].meaning, "a foreign name");
  assert.equal(
    explainCell("zoi gy. cpizda .gy.", poem)[2].meaning,
    "part of the quoted text",
  );
});

test("shared words keep one meaning and longer phrases come first", () => {
  const local = Object.values(usage).flatMap(Object.keys);
  assert.equal(new Set(local).size, local.length);
  const tablet = explainCell("badytci", "texts/emerald-tablet");
  const story = explainCell("badytci boxfo", "texts/to-kill-a-child");
  assert.match(tablet[0].meaning, /protection/);
  assert.deepEqual(story[1], tablet[0]);
  assert.equal(story[0].combination, true);
  assert.match(story[0].meaning, /bandage/);
  assert.equal(
    explainCell("fìnti")[0].meaning,
    explainCell("finti")[0].meaning,
  );
});

test("report new gaps across all reader sources and translations", () => {
  // Isolated spelling problems, one unverified form and a misplaced Spanish line.
  const outstanding = new Map([
    ["dictionary-with-examples", ["lу", "mi'u'u"]],
    ["muplis-database", ["visra", "ozutse"]],
    ["tlon-uqbar", ["Encantada", "olvida", "torna", "que"]],
  ]);
  for (const source of listKorporaBasenames()) {
    const known = outstanding.get(source) ?? [];
    const reader = loadReader(source);
    const missing: string[] = [];
    for (const row of reader.rows) {
      if (!("cells" in row)) continue;
      reader.columns.forEach(({ isLojban }, i) => {
        if (!isLojban) return;
        for (const entry of explainCell(String(row.cells[i]), reader.slug)) {
          if (entry.meaning === "No entry yet") missing.push(entry.word);
        }
      });
    }
    assert.deepEqual(
      missing.filter((word) => !known.includes(word)),
      [],
      source,
    );
    assert.ok(missing.length <= known.length, source);
  }
});

test("Mark 1–9 has a gloss for every word and identifies names", () => {
  const data = loadProcessedCorpus("gospel-of-mark");
  assert.ok(data);
  assert.deepEqual(getCorpusTranslationLanguages(data).sort(), [
    "en",
    "grc",
    "jbo",
    "ru",
  ]);
  const reader = buildKorporaReader(data, "glico");
  const rows = reader.rows.filter((row) => "cells" in row);
  assert.equal(reader.slug, "texts/gospel-of-mark");
  assert.equal(rows.length, 300);
  assert.equal(rows[0].verse, "Mk 1:1");
  assert.equal(rows.at(-1)?.verse, "Mk 9:49-50");
  assert.equal(new Set(rows.map((row) => row.verse)).size, rows.length);
  for (const { verse, cells } of rows) {
    assert.match(verse, /^Mk [1-9]:\d+(?:-\d+)?$/);
    const entries = explainCell(String(cells[0]), reader.slug);
    assert.ok(entries.length, verse);
    for (const { word, meaning } of entries) {
      assert.ok(meaning.trim(), verse);
      assert.notEqual(meaning, "No entry yet", verse + " " + word);
      assert.notEqual(meaning, "name", verse + " " + word);
    }
  }
  for (const word of [
    "kutytu'a", "pacyzu'e", "pifygau", "desyvi'u", "pifydi'u",
    "ruxyzau", "gasyju'o", "rokyko'a", "kucyga'a",
  ]) {
    const entries = explainCell(word, reader.slug);
    assert.equal(entries.length, 1, word);
    assert.equal(entries[0].word, word);
    assert.notEqual(entries[0].meaning, "No entry yet", word);
  }
  assert.match(explainCell("zo selsonci", reader.slug)[1].meaning, /Legion/);
  assert.match(explainCell("zo .bo,anerges.", reader.slug)[1].meaning, /Sons of Thunder/);
  assert.equal(explainCell(".iesus.", reader.slug)[0].meaning, "Jesus");
  assert.match(explainCell("flaju'o", reader.slug)[0].meaning, /scribe/);
  assert.match(explainCell("gubysku")[0].meaning, /announces/);
});
