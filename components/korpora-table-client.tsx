/**
 * Korpora column visibility: modern `section.korpora` + buttons, or legacy checkbox + label rows.
 */
import { useEffect, useState } from "react";
import { enableKorporaSelection, type ReadingSelection } from "./korpora-grid-selection";
import type { KorporaReader } from "../lib/korpora/readerHtml";
import type { Orthography } from "../lib/korpora/orthography";
import dynamic from "next/dynamic";

const KorporaGloss = dynamic(() => import("./korpora-gloss"));

const STORAGE_KEY = "korpora.hiddenColumns.v1";

function readHiddenMap(): Record<string, string[]> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, string[]>;
    }
    return {};
  } catch {
    return {};
  }
}

function writeHiddenMap(map: Record<string, string[]>) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    /* quota / private mode */
  }
}

function setColumnHidden(root: HTMLElement, button: HTMLButtonElement, hidden: boolean) {
  const colId = CSS.escape(button.dataset.korporaCol ?? "");
  for (const cell of root.querySelectorAll(`[data-korpora-grid] :is(th, td)[data-korpora-col="${colId}"]`)) {
    cell.classList.toggle("korpora__col--hidden", hidden);
  }
  button.setAttribute("aria-pressed", String(!hidden));
}

function syncColumns(root: HTMLElement, buttons: HTMLButtonElement[]) {
  const visible = buttons.filter((button) => button.getAttribute("aria-pressed") === "true");
  for (const button of buttons) {
    button.setAttribute("aria-disabled", String(visible.length === 1 && visible[0] === button));
  }
  const table = root.querySelector<HTMLElement>("table[data-korpora-grid]");
  table?.style.setProperty("--korpora-visible-cols", String(visible.length));
  const span = visible.length + 1;
  root.querySelectorAll<HTMLTableCellElement>(".korpora__figure-cell").forEach((cell) => {
    cell.colSpan = span;
  });
}

function legacyCellsWithColumnClass(container: HTMLElement, colId: string) {
  const token = `column-class-${colId}`;
  return Array.from(container.querySelectorAll("th, td")).filter((el) =>
    el.classList.contains(token)
  );
}

function setLegacyColumnHidden(container: HTMLElement, colId: string, hidden: boolean) {
  for (const el of legacyCellsWithColumnClass(container, colId)) {
    el.classList.toggle("korpora__col--hidden", hidden);
  }
  const input = document.getElementById(`hide-column-${colId}`);
  if (input instanceof HTMLInputElement) input.checked = hidden;
}

function colIdFromLegacyCheckbox(input: HTMLInputElement): string | null {
  if (!input.id.startsWith("hide-column-")) return null;
  return input.id.slice("hide-column-".length);
}

export default function KorporaTableClient({ storageSlug, reader, orthography }: {
  storageSlug: string;
  reader?: KorporaReader;
  orthography: Orthography;
}) {
  const [reading, setReading] = useState<ReadingSelection>();
  useEffect(() => {
    const modernRoots = document.querySelectorAll("section.korpora");
    const cleanups: Array<() => void> = [];

    if (modernRoots.length > 0) {
      modernRoots.forEach((node) => {
        const root = node as HTMLElement;
        const slug = root.dataset.korporaSlug ?? storageSlug;
        if (!slug) return;

        const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>("button.korpora__toggle"));
        const saved = readHiddenMap()[slug];
        if (Array.isArray(saved)) {
          const hidden = new Set(saved);
          if (buttons.every((button) => hidden.has(button.dataset.korporaCol ?? ""))) {
            hidden.delete(buttons[0]?.dataset.korporaCol ?? "");
          }
          for (const button of buttons) {
            setColumnHidden(root, button, hidden.has(button.dataset.korporaCol ?? ""));
          }
        }
        syncColumns(root, buttons);

        const stickyHeader = root.querySelector<HTMLElement>(".korpora__sticky");
        if (stickyHeader) {
          const observer = new ResizeObserver(() => {
            root.style.setProperty("--korpora-sticky-height", `${stickyHeader.offsetHeight}px`);
          });
          observer.observe(stickyHeader);
          cleanups.push(() => observer.disconnect());
        }

        const selection = enableKorporaSelection(root, setReading);
        if (selection) cleanups.push(selection.dispose);

        const onClick = (event: MouseEvent) => {
          const target = event.target;
          if (!(target instanceof Element)) return;
          const button = target.closest<HTMLButtonElement>("button");
          if (!button || !buttons.includes(button) || button.getAttribute("aria-disabled") === "true") return;
          setColumnHidden(root, button, button.getAttribute("aria-pressed") === "true");
          syncColumns(root, buttons);
          selection?.refresh();
          const map = readHiddenMap();
          map[slug] = buttons
            .filter((item) => item.getAttribute("aria-pressed") === "false")
            .map((item) => item.dataset.korporaCol ?? "");
          writeHiddenMap(map);
        };

        root.addEventListener("click", onClick);
        cleanups.push(() => root.removeEventListener("click", onClick));
      });

      return () => cleanups.forEach((fn) => fn());
    }

    const firstLegacy = document.querySelector(
      'input[type="checkbox"][id^="hide-column-"]'
    ) as HTMLInputElement | null;
    const legacyContainer = firstLegacy?.closest(".w-full") as HTMLElement | null;
    if (!legacyContainer || !storageSlug) return;

    const map = readHiddenMap();
    for (const colId of map[storageSlug] ?? []) {
      setLegacyColumnHidden(legacyContainer, colId, true);
    }

    const onChange = (e: Event) => {
      const input = e.target;
      if (!(input instanceof HTMLInputElement)) return;
      if (!legacyContainer.contains(input)) return;
      const colId = colIdFromLegacyCheckbox(input);
      if (!colId) return;
      const hidden = input.checked;
      setLegacyColumnHidden(legacyContainer, colId, hidden);
      const m = readHiddenMap();
      const set = new Set(m[storageSlug] ?? []);
      if (hidden) set.add(colId);
      else set.delete(colId);
      m[storageSlug] = [...set];
      writeHiddenMap(m);
    };

    legacyContainer.addEventListener("change", onChange);
    return () => legacyContainer.removeEventListener("change", onChange);
  }, [storageSlug]);

  const cell = reading?.cell;
  if (!reader || !cell || !(cell.parentElement instanceof HTMLTableRowElement)) return null;
  // rowIndex includes the column headings and the same figure rows as the reader.
  const row = reader.rows[cell.parentElement.rowIndex - 1];
  if (!row || "figure" in row) return null;
  const source = row.cells[cell.cellIndex - 1];
  const text = typeof source === "string" ? source : source.flat().join(" ");
  if (!text.trim()) return null;

  return (
    <KorporaGloss
      key={reader.slug}
      slug={reader.slug}
      cell={cell}
      text={text}
      orthography={orthography}
      onExtend={reading.extend}
      onClose={() => {
        setReading(undefined);
        cell.focus({ preventScroll: true });
      }}
    />
  );
}
