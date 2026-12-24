/**
 * Local CSV and TSV corpora in `data/assets/korpora-tsv/` with optional Markdown preambles.
 * Shared by the Next.js route and the korpora maintenance script.
 */
import fs from "fs";
import path from "path";
import { csvParseRows } from "d3-dsv";
import matter from "gray-matter";
import { escapeHtml, primaryColumnCount, type KorporaReader } from "./readerHtml";
import { sluggify } from "../html-prettifier/slugger";
import locales from "../../config/locales.json";
import { getKorporaTsvPath, getPublicAssetsPath } from "../paths";

type LangRecord = Record<string, {
  native: string;
  moreLanguages: string;
  andOthers: string;
  short: string;
  direction?: string;
  corpusAliases?: string[];
}>;
const langInfo = (locales as { languages: LangRecord }).languages;
/** Sheet column keys (`glico`, `lojbo`, …) — same set the old generator used for front matter. */
export const korporaLanguageKeys = Object.keys(langInfo);

export interface ProcessedCorpusData {
  headers: Record<string, { header: string; priority: number; author: string; description: string }>;
  slug: string;
  keywords: string;
  ogImage: string | undefined;
  columns: Record<string, string[]>;
  langs: string[];
  figurePlacements: { beforeDataRow: number; src: string }[];
  rowKinds: ("heading" | "meta" | "body")[];
  verses: string[];
  nowrapColIds: string[];
  rtlColIds: string[];
  columnsWithTables: Record<string, boolean>;
  basename: string;
}

export function cssifyName(text: string): string {
  return text.replace(
    /[!\"#$%&'\(\)\*\+,\.\/:;<=>\?\@\[\\\]\^`\{\|\}~\s]/g,
    "_"
  );
}

function prettifyGraymatter(str: string): string {
  return str
    .replace(/[\r\n]/g, " ")
    .replace(/ {2,}/g, " ")
    .replace(/:/g, "");
}

/** URL param `lang` is the locale short code (`en`, `eo`, …). Map to sheet column key (`glico`, …). */
export function langKeyFromShort(short: string): string {
  const entry = Object.entries(langInfo).find(([, v]) => v.short === short);
  return entry?.[0] ?? "glico";
}

export function shortFromLangKey(langKey: string): string {
  return langInfo[langKey]?.short ?? langKey;
}

export function getCorpusTranslationLanguages(data: ProcessedCorpusData): string[] {
  const columnNames = data.langs
    .filter((column) =>
      data.columns[column].some(
        (cell, index) => data.rowKinds[index] === "body" && cell.trim()
      )
    )
    .map((column) => column.replace(/\|\|/g, "").trim().toLowerCase());

  return Object.entries(langInfo)
    .filter(([key, { native, corpusAliases = [] }]) => {
      const labels = [native, ...corpusAliases].map((label) => label.toLowerCase());
      return columnNames.some(
        (name) => name === key || name.startsWith(`${key} `) || labels.includes(name)
      );
    })
    .map(([, { short }]) => short);
}

const corpusExtensions = [".csv", ".tsv"];

export function listKorporaSourceFiles(): string[] {
  const dir = getKorporaTsvPath();
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isFile() && corpusExtensions.includes(path.extname(d.name)))
    .map((d) => d.name)
    .sort();
}

export function listKorporaBasenames(): string[] {
  return [...new Set(listKorporaSourceFiles().map((file) => path.parse(file).name))].sort();
}

function parseCorpusRows(raw: string, extension: string) {
  const content = raw.replace(/^\uFEFF/, "");
  // Legacy TSV cells may start with a literal double quote, so only CSV uses
  // quote-aware parsing.
  const rows = extension === ".csv"
    ? csvParseRows(content).filter((row) => row.some((cell) => cell.trim()))
    : content.split(/\r?\n/).filter((line) => line.trim()).map((line) => line.split("\t"));
  if (rows.length < 2) {
    throw new Error("A corpus needs a header row and at least one data row.");
  }
  const [header, ...dataRows] = rows;
  const headerCells = header.map((cell) => cell.trim());
  const languageColumns = headerCells
    .map((lang, index) => ({ lang, index }))
    .filter(({ lang }) => !lang.startsWith("!"));
  const langs = languageColumns.map(({ lang }) => lang);
  const verseIndex = headerCells.indexOf("!verse");
  const columns: Record<string, string[]> = Object.fromEntries(langs.map((lang) => [lang, []]));
  const columnsWithTables: Record<string, boolean> = {};
  const verses: string[] = [];
  for (const lang of langs) {
    if (lang.includes("||")) columnsWithTables[lang] = true;
  }
  for (const cells of dataRows) {
    for (const { lang, index } of languageColumns) {
      columns[lang].push(cells[index] ?? "");
    }
    if (verseIndex !== -1) {
      verses.push(cells[verseIndex] ?? "");
    }
  }
  return { langs, columns, columnsWithTables, verses };
}

function orderLangsForPage(sheetLangs: string[], pageLangKey: string): string[] {
  if (sheetLangs.includes(pageLangKey)) {
    return [pageLangKey, ...sheetLangs.filter((l) => l !== pageLangKey)];
  }
  return [...sheetLangs];
}

function processColumnsToCorpus(
  basename: string,
  langs: string[],
  columns: Record<string, string[]>,
  columnsWithTables: Record<string, boolean>,
  verses: ProcessedCorpusData["verses"]
): ProcessedCorpusData {
  const slug = sluggify(columns["glico"]?.[1] ?? basename);
  const priority = (columns["lojbo"] ?? []).slice(4).join("\n").length;
  const headers: ProcessedCorpusData["headers"] = {};

  korporaLanguageKeys.forEach((lang) => {
    const header = prettifyGraymatter(
      columns[lang]?.[1] ?? columns["glico"]?.[1] ?? basename
    );
    const author = prettifyGraymatter(
      columns[lang]?.[2] ?? columns["glico"]?.[2] ?? ""
    );
    const translatedBy = prettifyGraymatter(
      columns[lang]?.[3] ?? columns["glico"]?.[3] ?? ""
    );
    headers[lang] = {
      header,
      priority,
      author,
      description: `${author} | ${translatedBy}`
        .trim()
        .replace(/ -$/, "")
        .trim(),
    };
  });

  const keywords = Object.keys(columns)
    .map((langKey) => columns[langKey]?.[1])
    .filter((column) => !!column)
    .join(", ");

  const rowCount = columns[langs[0]]?.length ?? 0;
  const italicizedRows: number[] = [];

  const rowKinds: ("heading" | "meta" | "body")[] = [];
  for (let indexNum = 0; indexNum < rowCount; indexNum++) {
    let kind: "heading" | "meta" | "body" = "body";
    if (indexNum === 0) kind = "heading";
    else if (indexNum < 4 || italicizedRows.includes(indexNum + 1)) kind = "meta";
    rowKinds.push(kind);
  }

  let ogImage: string | undefined;
  const figurePlacements: { beforeDataRow: number; src: string }[] = [];
  const publicAssetsPath = getPublicAssetsPath();
  const imageExtensions = ["svg", "png", "webp"];

  for (let indexNum = 0; indexNum < rowCount; indexNum++) {
    const lineNo = indexNum + 1;
    let candidatePath = "";
    for (const ext of imageExtensions) {
      const candidate = path.join(
        publicAssetsPath,
        "pixra",
        "texts",
        slug,
        `${lineNo}.${ext}`
      );
      if (fs.existsSync(candidate)) {
        candidatePath = path.join(
          "/assets",
          "pixra",
          "texts",
          slug,
          `${lineNo}.${ext}`
        );
        break;
      }
    }
    if (candidatePath) {
      ogImage = ogImage ?? candidatePath;
      figurePlacements.push({ beforeDataRow: indexNum, src: candidatePath });
    }
  }

  if (!ogImage) {
    const pixraDir = path.join(publicAssetsPath, "pixra", "texts", slug);
    if (fs.existsSync(pixraDir)) {
      const exts = new Set([".webp", ".png", ".svg", ".jpg", ".jpeg"]);
      const imageFiles = fs
        .readdirSync(pixraDir)
        .filter((name) => {
          const ext = path.extname(name).toLowerCase();
          if (!exts.has(ext)) return false;
          // Generated screen downscales (see `pnpm generate:cover-heroes`); must not win sort over `cover.webp`.
          if (name.toLowerCase().endsWith("-hero.webp")) return false;
          return true;
        })
        .sort();
      if (imageFiles.length > 0) {
        ogImage = path
          .join("/assets", "pixra", "texts", slug, imageFiles[0])
          .replace(/\\/g, "/");
      }
    }
  }

  const nowrapColIds = langs
    .filter((l: string) => l.includes("||"))
    .map((l: string) => cssifyName(l));
  const rtlColIds = langs
    .filter((l: string) => langInfo[l]?.direction === "RTL")
    .map((l: string) => cssifyName(l));

  return {
    headers,
    slug,
    keywords,
    ogImage,
    columns,
    langs,
    figurePlacements,
    rowKinds,
    verses,
    nowrapColIds,
    rtlColIds,
    columnsWithTables,
    basename,
  };
}

const processedCorpusCache = new Map<string, ProcessedCorpusData>();

export function loadProcessedCorpus(basename: string): ProcessedCorpusData | null {
  const cacheable = process.env.NODE_ENV === "production";
  const cached = cacheable ? processedCorpusCache.get(basename) : undefined;
  if (cached) return cached;

  const dir = getKorporaTsvPath();
  // CSV can preserve source fields that a compatibility TSV omits.
  for (const extension of corpusExtensions) {
    const sourcePath = path.join(dir, basename + extension);
    if (!fs.existsSync(sourcePath)) continue;
    const raw = fs.readFileSync(sourcePath, "utf-8");
    const { langs, columns, columnsWithTables, verses } = parseCorpusRows(raw, extension);
    const data = processColumnsToCorpus(basename, langs, columns, columnsWithTables, verses);
    if (cacheable) processedCorpusCache.set(basename, data);
    return data;
  }
  return null;
}

export function getPreambleMdPath(basename: string): string {
  return path.join(getKorporaTsvPath(), `${basename}.md`);
}

/** Optional `data/assets/korpora-tsv/<basename>.md` — frontmatter (`name`, `author`, `description`, …) + optional preamble body. */
type KorporaSidecarFields = {
  name?: string;
  title?: string;
  author?: string;
  description?: string;
  coverImage?: string;
  columns?: Map<string, string>;
  visibleColumns?: string[];
};

const sidecarCache = new Map<string, KorporaSidecarFields | null>();

function readKorporaSidecarFields(basename: string): KorporaSidecarFields {
  if (sidecarCache.has(basename)) {
    const c = sidecarCache.get(basename);
    return c ?? {};
  }
  const mdPath = getPreambleMdPath(basename);
  if (!fs.existsSync(mdPath)) {
    sidecarCache.set(basename, null);
    return {};
  }
  const raw = fs.readFileSync(mdPath, "utf-8");
  const { data } = matter(raw);
  const d = data as Record<string, unknown>;
  const coverRaw = d.coverImage;
  const coverImage =
    typeof coverRaw === "string" && coverRaw.startsWith("/assets/")
      ? coverRaw
      : undefined;
  const columns = d.columns;
  const out: KorporaSidecarFields = {
    name: typeof d.name === "string" ? d.name : undefined,
    title: typeof d.title === "string" ? d.title : undefined,
    author: typeof d.author === "string" ? d.author : undefined,
    description:
      typeof d.description === "string" ? d.description : undefined,
    coverImage,
    columns: columns && typeof columns === "object" && !Array.isArray(columns)
      ? new Map(Object.entries(columns).filter((entry): entry is [string, string] =>
          typeof entry[1] === "string"))
      : undefined,
    visibleColumns: Array.isArray(d.visibleColumns) ? d.visibleColumns.filter((col): col is string => typeof col === "string") : undefined,
  };
  sidecarCache.set(basename, out);
  return out;
}

/** Listing / preview title: `name` or `title` in sidecar, else TSV-derived title. */
export function resolveKorporaDisplayTitle(
  basename: string,
  tsvFallbackTitle: string
): string {
  const s = readKorporaSidecarFields(basename);
  const fromFm = (s.name ?? s.title)?.trim();
  return fromFm || tsvFallbackTitle;
}

/** Author line for listings and header: sidecar `author` if set, else TSV-derived. */
export function resolveKorporaAuthorLine(
  basename: string,
  tsvFallbackAuthor: string
): string {
  const s = readKorporaSidecarFields(basename);
  const a = s.author?.trim();
  return a || tsvFallbackAuthor;
}

/** Meta description: sidecar `description` if set, else TSV-derived. */
export function resolveKorporaDescriptionLine(
  basename: string,
  tsvFallbackDescription: string
): string {
  const s = readKorporaSidecarFields(basename);
  const d = s.description?.trim();
  return d || tsvFallbackDescription;
}

/** Preamble `coverImage` (`/assets/...`) when set; else callers fall back to corpus `ogImage`. */
export function resolveKorporaCoverImage(basename: string): string | undefined {
  return readKorporaSidecarFields(basename).coverImage;
}

/** Markdown body only (frontmatter stripped) for rendering below the corpus table. */
export function readKorporaPreambleBodyMarkdown(basename: string): string {
  const mdPath = getPreambleMdPath(basename);
  if (!fs.existsSync(mdPath)) return "";
  const raw = fs.readFileSync(mdPath, "utf-8");
  const { content } = matter(raw);
  return content.trim();
}

function corpusColumnLabel(lang: string): string {
  const clean = lang.replace(/\|\|/g, "").trim();
  if (clean === "suomi") return "Suomi";
  if (clean === "lojbo") return "Lojban";
  return langInfo[clean]?.native ?? clean;
}

function readerColumnGroup(basename: string, lang: string) {
  const source = lang.replace(/\|\|/g, "").trim().toLowerCase();
  if (
    source === "lojbo" || source === "lojban" ||
    (basename === "formal-gismu" && source === "word") ||
    (basename === "dictionary-with-examples" && source === "valsi")
  ) return 0;
  return /^(?:sampu\s+)?(?:lojbo|lojban)(?:\s|$)/.test(source) ? 1 : 2;
}

export function buildKorporaReader(
  data: ProcessedCorpusData,
  pageLangKey: string
): KorporaReader & { languageSummary: string } {
  const { columns, langs, figurePlacements, rowKinds, verses, nowrapColIds, rtlColIds, columnsWithTables } = data;
  const sidecar = readKorporaSidecarFields(data.basename);
  // Frontmatter maps source headers to reader labels in display order.
  const selected = [...(sidecar.columns?.keys() ?? [])].filter((lang) => langs.includes(lang));
  const available = selected.length ? selected : langs;
  const preferred = sidecar.visibleColumns?.filter((lang) => available.includes(lang));
  const displayOrder = preferred?.length
    ? [...new Set([...preferred, ...available])]
    : selected.length ? selected : orderLangsForPage(langs, pageLangKey);

  // Keep the primary Lojban text beside the line numbers, then its variants.
  // Stable sorting preserves the configured order within each group.
  const group = (lang: string) => readerColumnGroup(data.basename, lang);
  const langsOrdered = [...displayOrder].sort((a, b) => group(a) - group(b));
  const visible = new Set(preferred?.length ? preferred : langsOrdered);
  const nowrapSet = new Set(nowrapColIds);
  const rtlSet = new Set(rtlColIds);
  const locale = langInfo[pageLangKey] ?? langInfo.glico;
  const labelFor = (lang: string) => sidecar.columns?.get(lang) ?? corpusColumnLabel(lang);
  const names = Intl.DisplayNames.supportedLocalesOf(locale.short).length
    ? new Intl.DisplayNames(locale.short, { type: "language", fallback: "none" })
    : undefined;
  const labels = langsOrdered.slice(0, primaryColumnCount).map((lang) => {
    const code = langInfo[lang]?.short ?? (lang === "suomi" ? "fi" : undefined);
    // Keep the reader’s distinct labels for Lojban editions.
    if (!code || code.startsWith("jbo")) return labelFor(lang);
    return names?.of(code) ?? labelFor(lang);
  });
  const separator = locale.short === "zh" ? "、" : locale.short === "ar" ? "، " : ", ";
  const suffix = langsOrdered.length > primaryColumnCount
    ? (locale.short === "zh" ? "" : " ") + locale.andOthers
    : "";
  const readerColumns = langsOrdered.map((lang) => {
    const id = cssifyName(lang);
    const isLojban = group(lang) < 2;
    const code = langInfo[lang]?.short ?? (isLojban ? "jbo" : lang === "suomi" ? "fi" : undefined);
    const nowrap = nowrapSet.has(id) ? ' data-korpora-nowrap=""' : "";
    const language = code ? ` lang="${escapeHtml(code)}"` : "";
    return {
      id,
      label: escapeHtml(labelFor(lang)),
      attributes: `data-korpora-col="${id}"${nowrap}${language}`,
      visible: visible.has(lang),
      isLojban,
      rtl: rtlSet.has(id),
    };
  });

  const rowCount = columns[langs[0]]?.length ?? 0;
  const hasSourceNumbers = verses.some(Boolean);
  const figureAtRow = new Map(figurePlacements.map((f) => [f.beforeDataRow, f.src]));
  const rows: KorporaReader["rows"] = [];
  let line = 0;
  for (let index = 0; index < rowCount; index++) {
    const figure = figureAtRow.get(index);
    if (figure) rows.push({ figure: escapeHtml(figure) });

    const kind = rowKinds[index] ?? "body";
    if (hasSourceNumbers && kind !== "body") continue;
    line++;
    rows.push({
      verse: escapeHtml(verses[index] || String(line)),
      kind,
      cells: langsOrdered.map((lang) => {
        const text = columns[lang]?.[index] ?? "";
        return columnsWithTables[lang] && text.includes("|")
          ? text.split("||").map((row) => row.split("|").map((cell) => cell.trim()))
          : text;
      }),
    });
  }

  return {
    slug: `texts/${data.slug}`,
    columns: readerColumns,
    rows,
    moreLanguages: locale.moreLanguages,
    languageSummary: labels.join(separator) + suffix,
  };
}

export function getCorpusPostFields(
  data: ProcessedCorpusData,
  pageLangKey: string
): {
  title: string;
  description: string;
  keywords: string;
  author: string;
  priority: number;
  ogImage?: string;
} {
  const h = data.headers[pageLangKey] ?? data.headers["glico"];
  return {
    title: h.header,
    description: h.description,
    keywords: data.keywords,
    author: h.author,
    priority: h.priority,
    ogImage: data.ogImage,
  };
}

/** Lightweight metadata for listings (avoids full HTML build). */
export function getKorporaListingMeta(basename: string): {
  title: string;
  priority: number;
} | null {
  const data = loadProcessedCorpus(basename);
  if (!data) return null;
  const h = data.headers["glico"];
  return { title: h?.header ?? basename, priority: h.priority };
}
