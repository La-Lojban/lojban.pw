import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { dictionary, explainCell, type Dictionary } from "../lib/korpora/gloss";
import { convertOrthography, type Orthography } from "../lib/korpora/orthography";

type Props = {
  slug: string;
  cell: HTMLTableCellElement;
  text: string;
  orthography: Orthography;
  onExtend?: () => void;
  onClose: () => void;
};

const dictionaries = new Map<string, Promise<Dictionary>>();

function loadDictionary(slug: string) {
  const name = slug.slice("texts/".length);
  let pending = dictionaries.get(slug);
  if (!pending) {
    pending = import(`../data/learner/generated/${name}.json`)
      .then((module) => dictionary(module.default))
      .catch((error) => {
        dictionaries.delete(slug);
        throw error;
      });
    dictionaries.set(slug, pending);
  }
  return pending;
}

export default function KorporaGloss({ slug, cell, text, orthography, onExtend, onClose }: Props) {
  const pane = useRef<HTMLElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const slot = document.getElementById("korpora-gloss-slot");
  const [dict, setDict] = useState<Dictionary | null>();
  useEffect(() => {
    let active = true;
    loadDictionary(slug).then(
      (value) => { if (active) setDict(value); },
      () => { if (active) setDict(null); },
    );
    return () => { active = false; };
  }, [slug]);
  const entries = dict ? explainCell(text, dict) : [];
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
  }, [cell, dict]);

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
          {!dict && (
            <p role="status">
              {dict === null ? "Could not load word meanings. Close and reopen to retry." : "Loading word meanings…"}
            </p>
          )}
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
