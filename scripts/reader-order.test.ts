import assert from "node:assert/strict";
import { test } from "node:test";
import { renderKorporaReader } from "../lib/korpora/readerHtml";
import locales from "../config/locales.json";
import { buildKorporaReader, loadProcessedCorpus } from "../lib/korpora/corpusCore";

test("Lojban precedes page language, other translations and explicit column ordering", () => {
  for (const [slug, expected] of [
    ["forest-nymph", ["lojbo", "glico", "balgaro"]],
    ["alice-in-wonderland", ["lojbo", "lojbo_gi_e_nu_o_bredi", "glico"]],
    ["how-the-enemy-came-to-thlunrana", ["lojbo", "sampu_lojbo", "glico"]],
    ["dictionary-with-examples", ["valsi", "lojban", "english", "type_discrepancy"]],
  ] as const) {
    const source = loadProcessedCorpus(slug);
    assert.ok(source);
    const reader = buildKorporaReader(source, "glico");
    assert.deepEqual(reader.columns.map(c => c.id), expected, slug);
    assert.ok(reader.columns[0].isLojban);
    const first = reader.rows.find(row => "cells" in row);
    assert.ok(first && "cells" in first);
    assert.equal(first.cells[0], source.columns[expected[0]][0], slug);
  }
});

test("the chevron and metadata use the same three columns in every locale", () => {
  const source = loadProcessedCorpus("gospel-of-mark");
  assert.ok(source);
  for (const [key, locale] of Object.entries(locales.languages)) {
    const reader = buildKorporaReader(source, key);
    const { toolbarHtml } = renderKorporaReader({ ...reader, rows: [] });
    const [primary, extra] = toolbarHtml.split("<details");
    assert.equal(primary.match(/korpora__toggle/g)?.length, 3);
    assert.ok(extra.includes(`aria-label="${locale.moreLanguages}"`));
    assert.ok(extra.includes('data-korpora-col="rusko"'));
    assert.ok(reader.languageSummary.endsWith(locale.andOthers));
    if (key === "glico") assert.equal(reader.languageSummary, "Lojban, English, Ancient Greek and others");
  }
});

test("three columns need neither a chevron nor an overflow suffix", () => {
  const source = loadProcessedCorpus("forest-nymph");
  assert.ok(source);
  const reader = buildKorporaReader(source, "glico");
  assert.equal(reader.languageSummary, "Lojban, English, Bulgarian");
  assert.doesNotMatch(renderKorporaReader(reader).toolbarHtml, /<details/);
});
