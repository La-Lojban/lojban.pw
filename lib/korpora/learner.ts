import experimental from "../../data/learner/experimental.json";
import usage from "../../data/learner/usage.json";
import other from "../../data/learner/other.json";
import particles from "../../data/learner/cmavo.json";
import roots from "../../data/learner/gismu.json";
import places from "../../data/learner/places.json";
import phrases from "../../data/learner/combinations.json";
import { dictionary, explainCell as explain, type Dictionary, type Vocabulary } from "./gloss";
import type { KorporaReader } from "./readerHtml";

// Full vocabulary stays in build scripts and tests.
const shared = dictionary({
  cmavo: particles,
  predicates: { ...other, ...roots },
  experimentalWords: experimental,
  local: {},
  combinations: { ...places, ...phrases },
  phraseParts: Object.keys(phrases).flatMap((phrase) => phrase.split(" ")),
  longest: Math.max(...Object.keys(phrases).map((phrase) => phrase.split(" ").length)),
});
const localGlosses = new Map(
  Object.entries(usage).map(([slug, words]) => [`texts/${slug}`, new Map(Object.entries(words))]),
);

export function fullDictionary(slug: string): Dictionary {
  return { ...shared, local: localGlosses.get(slug) ?? shared.local };
}

export function explainCell(text: string, slug = "") {
  return explain(text, fullDictionary(slug));
}

export function* readerTexts(reader: KorporaReader) {
  for (const row of reader.rows) {
    if (!("cells" in row)) continue;
    for (const [i, cell] of row.cells.entries()) {
      if (reader.columns[i].isLojban) yield typeof cell === "string" ? cell : cell.flat().join(" ");
    }
  }
}

// Record successful lookups, including membership tests used to split joined words.
class UsedWords extends Map<string, string> {
  readonly used = new Map<string, string>();
  override get(key: string) {
    const value = super.get(key);
    if (value !== undefined) this.used.set(key, value);
    return value;
  }
  override has(key: string) {
    return this.get(key) !== undefined;
  }
}

class UsedParts extends Set<string> {
  readonly used = new Set<string>();
  override has(key: string) {
    if (!super.has(key)) return false;
    this.used.add(key);
    return true;
  }
}

export function buildVocabulary(reader: KorporaReader): Vocabulary {
  const source = fullDictionary(reader.slug);
  const dict = {
    cmavo: new UsedWords(source.cmavo),
    experimentalWords: new UsedWords(source.experimentalWords),
    predicates: new UsedWords(source.predicates),
    local: new UsedWords(source.local),
    combinations: new UsedWords(source.combinations),
    phraseParts: new UsedParts(source.phraseParts),
    longest: source.longest,
  };
  for (const text of readerTexts(reader)) explain(text, dict);
  return {
    cmavo: Object.fromEntries(dict.cmavo.used),
    experimentalWords: Object.fromEntries(dict.experimentalWords.used),
    predicates: Object.fromEntries(dict.predicates.used),
    local: Object.fromEntries(dict.local.used),
    combinations: Object.fromEntries(dict.combinations.used),
    phraseParts: [...dict.phraseParts.used],
    longest: dict.longest,
  };
}
