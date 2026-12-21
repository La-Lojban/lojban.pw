import assert from "node:assert/strict";
import { test } from "node:test";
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
