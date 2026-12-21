type Point = { row: number; column: number };
type SelectionKind = "cells" | "rows" | "columns";
type Gesture = { id: number; start: Point; kind: SelectionKind };

function selectionKind(point: Point): SelectionKind {
  return point.row === 0 ? "columns" : point.column === 0 ? "rows" : "cells";
}

const hiddenClass = "korpora__col--hidden";
const selectedClass = "korpora__selected";

function tsvCell(text: string) {
  return /["\t\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export type ReadingSelection = {
  cell: HTMLTableCellElement;
  extend?: () => void;
};

export function enableKorporaSelection(
  root: HTMLElement,
  onCell: (selection?: ReadingSelection) => void,
) {
  const table = root.querySelector<HTMLTableElement>("table[data-korpora-grid]");
  const copyButton = root.querySelector<HTMLButtonElement>(".korpora__copy");
  const liveRegion = root.querySelector<HTMLElement>(".korpora__selection-status");
  if (!table || !copyButton || !liveRegion) return;
  const copy = copyButton;
  const status = liveRegion;

  const headers = Array.from(table.querySelectorAll<HTMLTableCellElement>(".korpora__labels [data-korpora-col]"));
  const rows = Array.from(table.rows)
    .filter((row) => row.classList.contains("korpora__labels") || row.closest("tbody"))
    .map((row) => Array.from(row.querySelectorAll<HTMLTableCellElement>(":scope > [data-korpora-col]")))
    .filter((cells) => cells.length > 0);
  if (!rows.length || !headers.length) return;

  const points = new WeakMap<Element, Point>();
  rows.forEach((cells, row) => {
    cells.forEach((cell, column) => {
      points.set(cell, { row, column });
      cell.setAttribute("role", row === 0 ? "columnheader" : column === 0 ? "rowheader" : "gridcell");
      cell.setAttribute("aria-selected", "false");
      cell.tabIndex = -1;
    });
  });
  table.setAttribute("role", "grid");
  table.setAttribute("aria-multiselectable", "true");
  table.setAttribute("aria-label", "Translation cells");

  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let columns: number[] = [];
  let anchor: Point | undefined;
  let end: Point | undefined;
  let activeKind: SelectionKind = "cells";
  let focused: HTMLTableCellElement | undefined;
  let selected = new Set<HTMLTableCellElement>();
  let dragging: Gesture | undefined;
  let touchStart: (Gesture & { x: number; y: number }) | undefined;
  let pendingTap: { start: Point; kind: SelectionKind } | undefined;

  function pointAt(target: EventTarget | null) {
    const cell = target instanceof Element ? target.closest("td[data-korpora-col], th[data-korpora-col]") : null;
    return cell ? points.get(cell) : undefined;
  }

  function focusCell(point: Point, move = true, preventScroll = true) {
    const cell = rows[point.row]?.[point.column];
    if (!cell) return;
    if (focused && focused !== cell) focused.tabIndex = -1;
    focused = cell;
    cell.tabIndex = 0;
    if (move) cell.focus({ preventScroll });
  }

  function bounds() {
    if (!anchor || !end) return;
    const firstColumn = Math.min(anchor.column, end.column);
    const lastColumn = Math.max(anchor.column, end.column);
    return {
      firstRow: Math.min(anchor.row, end.row),
      lastRow: Math.max(anchor.row, end.row),
      columns: columns.filter((index) => index >= firstColumn && index <= lastColumn),
    };
  }

  function isLojban(point: Point) {
    return !!rows[point.row]?.[point.column]?.querySelector("[data-orthography]");
  }

  function paint() {
    const range = bounds();
    const next = new Set<HTMLTableCellElement>();
    if (range) {
      for (let row = range.firstRow; row <= range.lastRow; row++) {
        if (activeKind === "rows") next.add(rows[row][0]);
        for (const column of range.columns) {
          const cell = rows[row]?.[column];
          if (cell) next.add(cell);
        }
      }
    }
    for (const cell of selected) {
      if (!next.has(cell)) {
        cell.classList.remove(selectedClass);
        cell.setAttribute("aria-selected", "false");
      }
    }
    for (const cell of next) {
      if (!selected.has(cell)) {
        cell.classList.add(selectedClass);
        cell.setAttribute("aria-selected", "true");
      }
    }
    selected = next;
    copy.disabled = next.size === 0;
    delete copy.dataset.copied;
    copy.title = "Copy selected cells";
    status.textContent = next.size === 0 ? "" : pendingTap
      ? "Tap again to extend the selection."
      : `${next.size} ${next.size === 1 ? "cell" : "cells"} selected.`;
  }

  function explainSelection() {
    if (activeKind !== "cells" || selected.size !== 1 || !end || !isLojban(end)) {
      onCell();
      return;
    }
    // Touch readers can tap through successive cells. Keep two-tap range
    // selection available explicitly without making every second tap a range.
    const tap = pendingTap;
    pendingTap = undefined;
    status.textContent = "Word meanings available below the table.";
    onCell({
      cell: rows[end.row][end.column],
      extend: tap && (() => {
        pendingTap = tap;
        onCell();
        status.textContent = "Tap the last cell to extend the selection.";
      }),
    });
  }

  function clear() {
    onCell();
    anchor = end = undefined;
    activeKind = "cells";
    pendingTap = undefined;
    paint();
  }

  function select(start: Point, target: Point, kind: SelectionKind) {
    activeKind = kind;
    if (kind === "rows") {
      anchor = { row: start.row || 1, column: columns[1] };
      end = { row: target.row || 1, column: columns[columns.length - 1] };
    } else if (kind === "columns") {
      anchor = { row: 0, column: start.column };
      end = { row: rows.length - 1, column: target.column };
    } else {
      anchor = start;
      end = target;
    }
    paint();
    if (!dragging) explainSelection();
  }

  function clipboardText() {
    const range = bounds();
    if (!range) return "";
    const values = rows.slice(range.firstRow, range.lastRow + 1).map((cells) =>
      range.columns.map((column) => {
        const cell = cells[column];
        return (cell?.querySelector<HTMLElement>(".korpora__text") ?? cell)?.innerText.trim() ?? "";
      })
    );
    if (values.length === 1 && values[0].length === 1) return values[0][0];
    return values.map((line) => line.map(tsvCell).join("\t")).join("\n");
  }

  table.addEventListener("pointerdown", (event) => {
    const point = pointAt(event.target);
    if (!point || event.button !== 0 || !event.isPrimary) return;
    const kind = selectionKind(point);
    if (event.pointerType === "touch") {
      touchStart = { id: event.pointerId, start: point, kind, x: event.clientX, y: event.clientY };
      return;
    }
    event.preventDefault();
    pendingTap = undefined;
    const start = event.shiftKey && anchor ? anchor : point;
    dragging = { id: event.pointerId, start, kind };
    select(start, point, kind);
    focusCell(point);
  }, options);

  window.addEventListener("pointermove", (event) => {
    if (dragging?.id !== event.pointerId) return;
    const point = pointAt(document.elementFromPoint(event.clientX, event.clientY));
    if (!point || focused === rows[point.row]?.[point.column]) return;
    select(dragging.start, point, dragging.kind);
    focusCell(point);
  }, options);

  window.addEventListener("pointerup", (event) => {
    if (dragging?.id === event.pointerId) {
      dragging = undefined;
      explainSelection();
    }
    if (touchStart?.id !== event.pointerId) return;
    const { start, x, y, kind } = touchStart;
    touchStart = undefined;
    if (Math.hypot(event.clientX - x, event.clientY - y) > 10) return;
    const extend = pendingTap?.kind === kind ? pendingTap.start : undefined;
    pendingTap = extend ? undefined : { start, kind };
    select(extend ?? start, start, kind);
    focusCell(start);
  }, options);

  window.addEventListener("pointercancel", (event) => {
    if (dragging?.id === event.pointerId) {
      dragging = undefined;
      clear();
    }
    if (touchStart?.id === event.pointerId) touchStart = undefined;
  }, options);

  // Keyboard activation of a header button does not produce pointer events.
  table.addEventListener("click", (event) => {
    if (event.detail !== 0) return;
    const point = pointAt(event.target);
    if (!point || selectionKind(point) === "cells") return;
    pendingTap = undefined;
    select(point, point, selectionKind(point));
  }, options);

  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && selected.size) {
      event.preventDefault();
      clear();
      return;
    }
    const point = pointAt(event.target);
    if (!point) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
      event.preventDefault();
      pendingTap = undefined;
      select({ row: 0, column: columns[0] }, { row: 0, column: columns[columns.length - 1] }, "columns");
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key === " ") {
      event.preventDefault();
      select(point, point, "columns");
      return;
    }
    if (event.key === " " && event.shiftKey && point.row > 0) {
      event.preventDefault();
      select(point, point, "rows");
      return;
    }
    if (event.key === "Enter" && selectionKind(point) === "cells") {
      event.preventDefault();
      select(point, point, "cells");
      return;
    }
    if (event.key === " " && event.target instanceof HTMLButtonElement) return;
    let row = point.row;
    let column = columns.indexOf(point.column);
    switch (event.key) {
      case "ArrowUp": row--; break;
      case "ArrowDown": row++; break;
      case "ArrowLeft": column--; break;
      case "ArrowRight": column++; break;
      case "Home": column = 0; break;
      case "End": column = columns.length - 1; break;
      case " ": break;
      default: return;
    }
    event.preventDefault();
    const next = {
      row: Math.min(Math.max(0, row), rows.length - 1),
      column: columns[Math.min(Math.max(0, column), columns.length - 1)],
    };
    pendingTap = undefined;
    select(event.shiftKey ? anchor ?? point : next, next, event.key === " " ? selectionKind(point) : "cells");
    focusCell(next, true, false);
  }, options);

  root.addEventListener("copy", (event) => {
    if (!selected.size || !event.clipboardData) return;
    const textSelection = window.getSelection();
    if (textSelection && !textSelection.isCollapsed) return;
    event.preventDefault();
    event.clipboardData.setData("text/plain", clipboardText());
    copy.dataset.copied = "";
    status.textContent = "Selection copied.";
  }, options);

  copy.addEventListener("click", async () => {
    if (!selected.size) return;
    try {
      await navigator.clipboard.writeText(clipboardText());
      copy.dataset.copied = "";
      status.textContent = "Selection copied.";
    } catch {
      delete copy.dataset.copied;
      copy.title = "Retry copying selected cells";
      status.textContent = "Clipboard unavailable. Use your keyboard’s copy shortcut.";
    }
  }, options);

  function refresh() {
    columns = headers.flatMap((header, index) => header.classList.contains(hiddenClass) ? [] : [index]);
    clear();
    if (columns.length) focusCell({ row: Math.min(1, rows.length - 1), column: columns[0] }, false);
  }
  refresh();

  return { refresh, dispose: () => listeners.abort() };
}
