import { mkdirSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildKorporaReader, listKorporaBasenames, loadProcessedCorpus } from "../lib/korpora/corpusCore";
import { buildVocabulary } from "../lib/korpora/learner";

const dir = "data/learner/generated";
mkdirSync(dir, { recursive: true });
const stale = new Set(readdirSync(dir).filter((file) => file.endsWith(".json")));
for (const name of listKorporaBasenames()) {
  const corpus = loadProcessedCorpus(name);
  if (!corpus) throw new Error(`Cannot load ${name}`);
  const reader = buildKorporaReader(corpus, "glico");
  const subset = buildVocabulary(reader);
  const file = name + ".json";
  writeFileSync(join(dir, file), JSON.stringify(subset));
  stale.delete(file);
}
for (const file of stale) unlinkSync(join(dir, file));
