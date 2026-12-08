/**
 * Local CSV and TSV corpora in `data/assets/korpora-tsv/` with optional Markdown preambles.
 * Shared by the Next.js route and the korpora maintenance script.
 */
import fs from "fs";
import path from "path";
import { csvParseRows } from "d3-dsv";
import matter from "gray-matter";
import { sluggify } from "../html-prettifier/slugger";
import locales from "../../config/locales.json";
import { getKorporaTsvPath, getPublicAssetsPath } from "../paths";

type LangRecord = Record<string, {
  native: string;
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

function escapeHtml(text: string): string {
  const map: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  };
  return text.replace(/[&<>"']/g, (m) => map[m]);
}

function prettifyGraymatter(str: string): string {
  return str
    .replace(/[\r\n]/g, " ")
    .replace(/ {2,}/g, " ")
    .replace(/:/g, "");
}

function parseTableCell(cellContent: string | null | undefined): string {
  if (!cellContent) return "";
  const rows = cellContent.split("||");
  let tableHtml =
    '<table class="inner-table w-full border-collapse border border-gray-300">';
  rows.forEach((row) => {
    const cells = row.split("|");
    tableHtml += "<tr>";
    cells.forEach((cell) => {
      tableHtml += `<td class="border border-gray-300 px-2 py-1">${escapeHtml(cell.trim())}</td>`;
    });
    tableHtml += "</tr>";
  });
  tableHtml += "</table>";
  return tableHtml;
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

export function loadProcessedCorpus(basename: string): ProcessedCorpusData | null {
  const dir = getKorporaTsvPath();
  // CSV can preserve source fields that a compatibility TSV omits.
  for (const extension of corpusExtensions) {
    const sourcePath = path.join(dir, basename + extension);
    if (!fs.existsSync(sourcePath)) continue;
    const raw = fs.readFileSync(sourcePath, "utf-8");
    const { langs, columns, columnsWithTables, verses } = parseCorpusRows(raw, extension);
    return processColumnsToCorpus(basename, langs, columns, columnsWithTables, verses);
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

export function buildKorporaReader(
  data: ProcessedCorpusData,
  pageLangKey: string
) {
  const { columns, langs, figurePlacements, rowKinds, verses, nowrapColIds, rtlColIds, columnsWithTables } = data;
  const sidecar = readKorporaSidecarFields(data.basename);
  // Frontmatter maps source headers to reader labels in display order.
  const selected = [...(sidecar.columns?.keys() ?? [])].filter((lang) => langs.includes(lang));
  const available = selected.length ? selected : langs;
  const preferred = sidecar.visibleColumns?.filter((lang) => available.includes(lang));
  const langsOrdered = preferred?.length
    ? [...new Set([...preferred, ...available])]
    : selected.length ? selected : orderLangsForPage(langs, pageLangKey);
  const columnLabel = (lang: string) => sidecar.columns?.get(lang) ?? corpusColumnLabel(lang);
  const hasSourceNumbers = verses.some(Boolean);
  const visible = new Set(preferred?.length ? preferred : langsOrdered);
  const nowrapSet = new Set(nowrapColIds);
  const rtlSet = new Set(rtlColIds);
  const columnAttrs = (lang: string) => {
    const id = cssifyName(lang);
    const code = lang === "suomi" ? "fi" : langInfo[lang]?.short;
    const nowrap = nowrapSet.has(id) ? ' data-korpora-nowrap=""' : "";
    const language = code ? ` lang="${escapeHtml(code)}"` : "";
    return `data-korpora-col="${escapeHtml(id)}"${nowrap}${language}`;
  };
  const hiddenClass = (lang: string) => visible.has(lang) ? "" : " korpora__col--hidden";

  const buttons = langsOrdered.map((lang) =>
    `<button type="button" class="korpora__toggle" data-korpora-col="${escapeHtml(cssifyName(lang))}" aria-pressed="${visible.has(lang)}">${escapeHtml(columnLabel(lang))}</button>`
  );

  const rowCount = columns[langs[0]]?.length ?? 0;
  const nCols = visible.size + 1;
  let line = 0;
  const bodyRows: string[] = [];
  const figureAtRow = new Map(figurePlacements.map((f) => [f.beforeDataRow, f.src]));
  for (let index = 0; index < rowCount; index++) {
    const figSrc = figureAtRow.get(index);
    if (figSrc) {
      bodyRows.push(`<tr role="row" class="korpora__row korpora__row--figure">
        <td class="korpora__figure-cell" colspan="${nCols}">
          <div class="korpora__figure-wrap"><img class="korpora__figure-img" src="${escapeHtml(figSrc)}" alt="" /></div>
        </td>
      </tr>`);
    }
    const kind = rowKinds[index] ?? "body";
    if (hasSourceNumbers && kind !== "body") continue;
    line++;
    const verse = escapeHtml(verses[index] || String(line));

    const cells = langsOrdered.map((lang) => {
      const colId = cssifyName(lang);
      const text = columns[lang]?.[index] ?? "";
      const content = columnsWithTables[lang] && text.includes("|") ? parseTableCell(text) : escapeHtml(text);
      const tdClass = [
        "korpora__td",
        kind !== "body" ? `korpora__td--${kind}` : "",
        rtlSet.has(colId) ? "korpora__td--rtl" : "",
      ].filter(Boolean).join(" ");
      return `<td class="${tdClass}${hiddenClass(lang)}" ${columnAttrs(lang)}><div class="korpora__text">${content}</div></td>`;
    });
    cells.unshift(`<th scope="row" class="korpora__verse" data-korpora-col="verse"><button type="button" class="korpora__select-row" aria-label="Select row ${verse}">${verse}</button></th>`);
    bodyRows.push(`<tr role="row" class="korpora__row" id="verse-${verse}">${cells.join("")}</tr>`);
  }

  const labels = langsOrdered.map((lang) => {
    const label = escapeHtml(columnLabel(lang));
    return `<th scope="col" class="korpora__th${hiddenClass(lang)}" ${columnAttrs(lang)}><button type="button" class="korpora__select-column" aria-label="Select ${label} column">${label}</button></th>`;
  });
  labels.unshift('<th scope="col" class="korpora__verse" data-korpora-col="verse"><button type="button" class="korpora__select-column" aria-label="Select line numbers column">Line</button></th>');

  // Copy and Check paths from Lucide (ISC, https://lucide.dev/license).
  const icon = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"';

  return {
    slug: `texts/${data.slug}`,
    columns: langsOrdered.map(cssifyName).join(","),
    toolbarHtml: `${buttons.join("\n  ")}
      <button type="button" class="korpora__copy" aria-label="Copy selected cells" title="Copy selected cells" disabled>
        <svg ${icon} data-copy-icon="copy"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
        <svg ${icon} data-copy-icon="check"><path d="M20 6 9 17l-5-5"/></svg>
      </button>
      <span class="korpora__selection-status sr-only" role="status"></span>`,
    tableHtml: `<table data-korpora-grid class="korpora__table" role="table" style="--korpora-visible-cols: ${visible.size}">
      <thead class="korpora__thead">
        <tr class="korpora__labels">${labels.join("")}</tr>
      </thead>
      <tbody role="rowgroup">
      ${bodyRows.join("\n")}
      </tbody>
    </table>`,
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
