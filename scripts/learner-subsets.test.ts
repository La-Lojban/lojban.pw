import assert from "node:assert/strict";
import { test } from "node:test";
import { buildKorporaReader, listKorporaBasenames, loadProcessedCorpus } from "../lib/korpora/corpusCore";
import { dictionary, explainCell as explainSubset } from "../lib/korpora/gloss";
import { buildVocabulary, explainCell, readerTexts } from "../lib/korpora/learner";

for (const name of listKorporaBasenames()) {
  test(`serialized dictionary preserves all glosses for ${name}`, () => {
    const data = loadProcessedCorpus(name);
    assert.ok(data);
    const reader = buildKorporaReader(data, "glico");
    if (name === "alice-in-wonderland") {
      // Only Gleki's translation is in scope for Alice regression checks.
      for (const column of reader.columns) column.isLojban = column.id === "lojbo_gi_e_nu_o_bredi";
    }
    const subset = dictionary(JSON.parse(JSON.stringify(buildVocabulary(reader))));
    let count = 0;
    for (const text of readerTexts(reader)) {
      assert.deepEqual(explainSubset(text, subset), explainCell(text, reader.slug), text);
      count++;
    }
    assert.ok(count > 0);
    if (name === "gospel-of-mark") {
      assert.ok(!subset.predicates.has("tankoi"));
      assert.ok(subset.predicates.has("pacyzu'e"));
    }
  });
}
