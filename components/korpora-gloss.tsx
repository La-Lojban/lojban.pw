import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { explainCell } from "../lib/korpora/learner";
import { convertOrthography, type Orthography } from "../lib/korpora/orthography";

type Props = {
  slug: string;
  cell: HTMLTableCellElement;
  text: string;
  orthography: Orthography;
  onExtend?: () => void;
  onClose: () => void;
};

export default function KorporaGloss({ slug, cell, text, orthography, onExtend, onClose }: Props) {
  const pane = useRef<HTMLElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const slot = document.getElementById("korpora-gloss-slot");
  const entries = explainCell(text, slug);
  const combinations = entries.filter((entry) => entry.combination);
  const words = entries.filter((entry) => !entry.combination);
  const line = cell.parentElement?.firstElementChild?.textContent;

  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = 0;
    const reader = cell.closest(".korpora");
    reader?.classList.add("korpora--reading");
    const header = reader?.querySelector(".korpora__sticky");
    const top = Math.max(0, header?.getBoundingClientRect().bottom ?? 0);
    const bottom = pane.current?.getBoundingClientRect().top ?? window.innerHeight;
    const rect = cell.getBoundingClientRect();
    if (rect.top < top || rect.bottom > bottom) {
      cell
        .closest("main")
        ?.scrollBy(0, rect.top - top - Math.max(0, (bottom - top - rect.height) / 2));
    }
    return () => reader?.classList.remove("korpora--reading");
  }, [cell]);

  if (!slot) return null;
  return createPortal(
    <aside
      ref={pane}
      className="korpora-gloss"
      aria-label="Word meanings"
      lang="en"
      dir="ltr"
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <div className="mx-auto flex h-full max-w-7xl flex-col px-4 sm:px-6">
        <div className="flex shrink-0 items-center gap-3 border-b border-stone-200">
          <strong role="status">Line {line} · Word by word</strong>
          {onExtend ? (
            <button type="button" className="min-h-11 text-sm underline" onClick={onExtend}>
              Select range
            </button>
          ) : (
            <span className="text-sm text-stone-600">... = a place to fill</span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="ml-auto h-11 w-11 shrink-0 rounded hover:bg-stone-100"
            aria-label="Close word meanings"
            title="Close (Esc)"
          >
            <span aria-hidden="true" className="text-2xl">
              ×
            </span>
          </button>
        </div>
        <div
          ref={list}
          className="korpora-gloss__scroll"
          tabIndex={0}
          role="region"
          aria-label="Glossary"
        >
          {[
            { label: "Combinations", items: combinations },
            { label: "Words in reading order", items: words },
          ].map(
            ({ label, items }) =>
              items.length > 0 && (
                <div key={label}>
                  {combinations.length > 0 && (
                    <div className="bg-stone-100 px-1 py-1 text-sm font-semibold">{label}</div>
                  )}
                  <ol aria-label={label}>
                    {items.map(({ word, meaning, count, note }, index) => (
                      <li key={index}>
                        <strong>
                          <span lang="jbo" className="korpora__text" data-orthography={orthography}>
                            {convertOrthography(word, orthography)}
                          </span>
                          {count && <small className="whitespace-nowrap"> ×{count}</small>}
                        </strong>
                        <span>
                          {meaning}
                          {note && <small className="ml-2 text-stone-600">({note})</small>}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              ),
          )}
        </div>
      </div>
    </aside>,
    slot,
  );
}
