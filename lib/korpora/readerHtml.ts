import { convertOrthography, defaultOrthography, type Orthography } from "./orthography";

const htmlEntities: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#039;",
};

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => htmlEntities[character]);
}

type ReaderColumn = {
  id: string;
  label: string;
  attributes: string;
  visible: boolean;
  rtl: boolean;
  isLojban: boolean;
};

type ReaderRow =
  | { figure: string }
  | { verse: string; kind: "heading" | "meta" | "body"; cells: (string | string[][])[] };

export const primaryColumnCount = 3;

export type KorporaReader = {
  moreLanguages: string;
  slug: string;
  columns: ReaderColumn[];
  rows: ReaderRow[];
};

/** Render the same table from compact page data during export and client navigation. */
export function renderKorporaReader(
  { columns, rows, moreLanguages }: KorporaReader,
  orthography: Orthography = defaultOrthography,
) {
  const numVisible = columns.filter(({ visible }) => visible).length;
  const buttons = columns.map(({ id, label, visible }) =>
    `<button type="button" class="korpora__toggle" data-korpora-col="${id}" aria-pressed="${visible}">${label}</button>`
  );

  const labels = columns.map(({ attributes, label, visible }) => {
    const className = visible ? "korpora__th" : "korpora__th korpora__col--hidden";
    return `<th scope="col" class="${className}" ${attributes}><button type="button" class="korpora__select-column" aria-label="Select ${label} column">${label}</button></th>`;
  });
  labels.unshift('<th scope="col" class="korpora__verse" data-korpora-col="verse"><button type="button" class="korpora__select-column" aria-label="Select line numbers column">Line</button></th>');

  const cellColumns = columns.map(({ attributes, visible, rtl, isLojban }) => ({
    isLojban,
    attributes,
    rtlClass: rtl ? " korpora__td--rtl" : "",
    hiddenClass: visible ? "" : " korpora__col--hidden",
  }));

  const bodyRows = rows.map((row) => {
    if ("figure" in row) {
      return `<tr role="row" class="korpora__row korpora__row--figure">
        <td class="korpora__figure-cell" colspan="${numVisible + 1}">
          <div class="korpora__figure-wrap"><img class="korpora__figure-img" src="${row.figure}" alt="" loading="lazy" decoding="async" /></div>
        </td>
      </tr>`;
    }

    const { verse, kind, cells } = row;
    const kindClass = kind === "body" ? "" : ` korpora__td--${kind}`;
    const content = cells.map((cell, index) => {
      const { attributes, rtlClass, hiddenClass, isLojban } = cellColumns[index];
      const script = isLojban ? ` data-orthography="${orthography}"` : "";
      const text = (source: string) =>
        escapeHtml(isLojban ? convertOrthography(source, orthography) : source);
      const html = typeof cell === "string"
        ? text(cell)
        : '<table class="inner-table w-full border-collapse border border-gray-300">'
          + cell.map((row) => "<tr>" + row.map((value) =>
            `<td class="border border-gray-300 px-2 py-1">${text(value)}</td>`
          ).join("") + "</tr>").join("") + "</table>";
      return `<td class="korpora__td${kindClass}${rtlClass}${hiddenClass}" ${attributes}><div class="korpora__text"${script}>${html}</div></td>`;
    });
    const rowLabel = `<th scope="row" class="korpora__verse" data-korpora-col="verse"><button type="button" class="korpora__select-row" aria-label="Select row ${verse}">${verse}</button></th>`;
    return `<tr role="row" class="korpora__row" id="verse-${verse}">${rowLabel}${content.join("")}</tr>`;
  });

  // Copy and Check paths from Lucide (ISC, https://lucide.dev/license).
  const icon = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"';
  const overflow = buttons.length > primaryColumnCount
    ? `<details class="korpora__more">
        <summary aria-label="${escapeHtml(moreLanguages)}" title="${escapeHtml(moreLanguages)}">
          <svg ${icon}><path d="m6 9 6 6 6-6"/></svg>
        </summary>
        <div>${buttons.slice(primaryColumnCount).join("\n")}</div>
      </details>`
    : "";
  return {
    columns: columns.map(({ id }) => id).join(","),
    toolbarHtml: `${buttons.slice(0, primaryColumnCount).join("\n  ")}${overflow}
      <button type="button" class="korpora__copy" aria-label="Copy selected cells" title="Copy selected cells" disabled>
        <svg ${icon} data-copy-icon="copy"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
        <svg ${icon} data-copy-icon="check"><path d="M20 6 9 17l-5-5"/></svg>
      </button>
      <span class="korpora__selection-status sr-only" role="status"></span>`,
    tableHtml: `<table data-korpora-grid class="korpora__table" role="table" style="--korpora-visible-cols: ${numVisible}">
      <thead class="korpora__thead">
        <tr class="korpora__labels">${labels.join("")}</tr>
      </thead>
      <tbody role="rowgroup">
      ${bodyRows.join("\n")}
      </tbody>
    </table>`,
  };
}
