import experimental from "../../data/learner/experimental.json";
import usage from "../../data/learner/usage.json";
import other from "../../data/learner/other.json";
import particles from "../../data/learner/cmavo.json";
import roots from "../../data/learner/gismu.json";
import places from "../../data/learner/places.json";
import phrases from "../../data/learner/combinations.json";
import { isCmevla } from "./orthography";

const localGlosses = new Map<string, Map<string, string>>(
  Object.entries(usage).map(
    ([slug, words]) => [`texts/${slug}`, new Map<string, string>(Object.entries(words))] as const,
  ),
);
const experimentalWords = new Map(Object.entries(experimental));
const cmavo = new Map(Object.entries(particles));
const predicates = new Map(Object.entries({ ...other, ...roots }));
const combinations = new Map(Object.entries({ ...places, ...phrases }));
const phraseParts = new Set(Object.keys(phrases).flatMap((phrase) => phrase.split(" ")));
const longest = Math.max(...Object.keys(phrases).map((phrase) => phrase.split(" ").length));
const digits = "no pa re ci vo mu xa ze bi so".split(" ");

type Token = { word: string; key: string; quoted?: string };
export type Gloss = {
  word: string;
  meaning: string;
  count?: number;
  note?: string;
  combination?: boolean;
};

function normalize(word: string) {
  return word
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300\u0301,]/g, "")
    .replace(/[’ʼh]/g, "'");
}

// CLL §§4.3, 4.6. A consonant pair in the first five letters rules
// out joined particles. A y-hyphen can hide the pair, as in pacyzu'e.
// Require two vowel nuclei so letter names with bu can still split.
function hasBrivlaShape(key: string) {
  if (!/[aeiou]$/.test(key) || !/[aeiou].*[aeiou]/.test(key)) return false;
  const start = key.replace(/[y']/g, "").slice(0, 5);
  return /[bcdfgjklmnprstvxz]{2}/.test(start);
}

function splitWord(word: string, local?: ReadonlyMap<string, string>) {
  const key = normalize(word);
  if (
    cmavo.has(key) ||
    predicates.has(key) ||
    experimentalWords.has(key) ||
    local?.has(key) ||
    phraseParts.has(key) ||
    hasBrivlaShape(key)
  ) return [word];
  // A consonant starts the next particle in joined forms like .ije or lenu.
  const parts = word.split(/(?=[bcdfgjklmnprstvxz])/i);
  return parts.every((part) => cmavo.has(normalize(part)) || phraseParts.has(normalize(part)))
    ? parts
    : [word];
}

function tokenize(text: string, slug: string) {
  const local = localGlosses.get(slug);
  const words = text.normalize("NFC").match(/[\p{L}\p{N}]+(?:['’ʼ,][\p{L}\p{N}]+)*/gu) ?? [];
  const result: Token[] = [];
  let delimiter: string | undefined;
  let quoteNext = false;
  let foreign: string | undefined;
  for (const word of words) {
    const key = normalize(word);
    if (foreign) {
      result.push({ word, key, quoted: foreign });
      foreign = undefined;
      continue;
    }
    if (delimiter !== undefined) {
      const marker = !delimiter || key === delimiter;
      result.push({ word, key, quoted: marker ? "quotation marker" : "part of the quoted text" });
      delimiter = delimiter === key ? undefined : delimiter || key;
      continue;
    }
    for (const part of splitWord(word, local)) {
      const token = normalize(part);
      if (quoteNext) {
        const reading = local?.get(token);
        result.push({
          word: part,
          key: token,
          quoted: reading ? `the quoted word “${reading}”` : "the quoted word",
        });
        quoteNext = false;
        continue;
      }
      result.push({ word: part, key: token });
      if (token === "zoi" || token === "la'o") delimiter = "";
      if (token === "zo'oi") foreign = "the quoted foreign word";
      if (token === "la'oi") foreign = "a foreign name";
      if (token === "zo") quoteNext = true;
    }
  }
  return result;
}

// CLL §19.3 uses different thresholds in speech. These are written texts.
function repeatedMeaning(key: string, count: number) {
  if (key === "ni'o") {
    if (count === 2)
      return "starts a new context. Earlier pronoun and relation labels are cleared. Tense and attitude cues stay in effect.";
    return "marks a major topic change. Earlier pronoun and relation labels, tense and attitude cues are all reset.";
  }
  if (digits.includes(key)) return String(digits.indexOf(key)).repeat(count);
  if (key === "no'i")
    return "returns to an earlier, broader topic and restores its time setting and pronoun assignments";
  return count <= longest ? combinations.get(Array(count).fill(key).join(" ")) : undefined;
}

function wordGlosses(tokens: Token[], slug: string) {
  const local = localGlosses.get(slug);
  const result: Gloss[] = [];
  for (let i = 0; i < tokens.length; ) {
    const { word, key, quoted } = tokens[i];
    let end = i + 1;
    while (tokens[end]?.key === key && tokens[end].quoted === quoted) end++;
    const count = end - i;
    const meaning =
      quoted ??
      (count > 1 ? repeatedMeaning(key, count) : undefined) ??
      cmavo.get(key) ??
      predicates.get(key) ??
      experimentalWords.get(key) ??
      local?.get(key) ??
      (isCmevla(key) ? "name" : /^\d+$/.test(key) ? "number" : "No entry yet");
    const gloss: Gloss = { word, meaning };
    if (count > 1) gloss.count = count;
    if (!quoted && experimentalWords.has(key)) gloss.note = "experimental";
    if (!quoted && local?.has(key)) gloss.note = "in this text";
    result.push(gloss);
    i = end;
  }
  return result;
}

function phraseGlosses(tokens: Token[]) {
  const result: Gloss[] = [];
  for (let i = 0; i < tokens.length; ) {
    const start = tokens[i];
    if (start.quoted) {
      i++;
      continue;
    }
    let end = i;
    while (end < tokens.length && !tokens[end].quoted && digits.includes(tokens[end].key)) end++;
    // Prefer a full expression like pa no moi over a shorter prefix like pa no.
    const numberEnd = end;
    let meaning: string | undefined;
    for (end = Math.min(tokens.length, i + longest); end >= Math.max(i + 2, numberEnd); end--) {
      const span = tokens.slice(i, end);
      if (span.some((t) => t.quoted)) continue;
      meaning = combinations.get(span.map((t) => t.key).join(" "));
      if (meaning) break;
    }
    if (!meaning && numberEnd > i + 1) {
      end = numberEnd;
      meaning = tokens
        .slice(i, end)
        .map((t) => digits.indexOf(t.key))
        .join("");
    }
    if (!meaning) {
      i++;
      continue;
    }
    const span = tokens.slice(i, end);
    if (!span.every((t) => t.key === start.key)) {
      const word = span.map((t) => t.word).join(" ");
      const previous = result.at(-1);
      if (previous && normalize(previous.word) === normalize(word)) {
        previous.count = (previous.count ?? 1) + 1;
      } else {
        result.push({ word, meaning, combination: true });
      }
    }
    i = end;
  }
  return result;
}

export function explainCell(text: string, slug = ""): Gloss[] {
  const tokens = tokenize(text, slug);
  return [...phraseGlosses(tokens), ...wordGlosses(tokens, slug)];
}
