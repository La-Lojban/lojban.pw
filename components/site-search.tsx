import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { MagnifyingGlassIcon } from "@heroicons/react/24/solid";

type SearchResult = {
  title: string;
  pageTitle?: string;
  url: string;
  snippet: string;
};

type SearchResponse = {
  id: number;
  results?: SearchResult[];
};

export function SiteSearch({
  currentLanguage,
  getColor,
}: {
  currentLanguage: string;
  getColor: (className: string) => string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const worker = useRef<Worker | null>(null);
  const requestId = useRef(0);
  const resultsPane = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [response, setResponse] = useState<{
    query: string;
    language: string;
    results?: SearchResult[];
  }>();
  const [active, setActive] = useState(-1);
  const searchQuery = query.trim();

  useEffect(() => () => worker.current?.terminate(), []);

  useEffect(() => {
    if (!open || !searchQuery) return;

    const id = ++requestId.current;
    function complete(results?: SearchResult[]) {
      if (id !== requestId.current) return;
      setResponse({ query: searchQuery, language: currentLanguage, results });
      setActive(-1);
      resultsPane.current?.scrollTo(0, 0);
    }

    const timer = window.setTimeout(() => {
      try {
        const searchWorker = worker.current ?? new Worker("/search-worker.js");
        worker.current = searchWorker;
        searchWorker.onmessage = ({ data }: MessageEvent<SearchResponse>) => {
          if (data.id === id) complete(data.results);
        };
        searchWorker.onerror = () => {
          searchWorker.terminate();
          worker.current = null;
          complete();
        };
        searchWorker.postMessage({ id, query: searchQuery, currentLanguage });
      } catch {
        complete();
      }
    }, 120);

    return () => {
      window.clearTimeout(timer);
      requestId.current++;
    };
  }, [open, searchQuery, currentLanguage]);

  function openSearch() {
    const element = dialog.current;
    if (!element || element.open) return;
    element.showModal();
    input.current?.focus();
    setOpen(true);
  }

  function closeSearch(restoreFocus = true) {
    dialog.current?.close();
    setOpen(false);
    setQuery("");
    setResponse(undefined);
    setActive(-1);
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    function onShortcut(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k")
        return;
      event.preventDefault();
      if (event.repeat) return;
      if (dialog.current?.open) closeSearch();
      else openSearch();
    }
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  const results = searchQuery ? response?.results : undefined;
  const current =
    response?.query === searchQuery && response.language === currentLanguage;
  const message = !searchQuery
    ? "Type to search the site."
    : !response
      ? "Searching…"
      : response?.results
        ? "No results found."
        : "Search couldn’t load. Edit your query to try again.";

  function selectResult(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!current || !results?.length) return;
    const link =
      resultsPane.current?.querySelectorAll("a")[Math.max(0, active)];
    link?.click();
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label="Search"
        aria-haspopup="dialog"
        onClick={openSearch}
        className={`mx-1 flex size-11 items-center justify-center rounded-md text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${getColor("bg-deep-orange-300")} ${getColor("hover:bg-deep-orange-200")}`}
      >
        <MagnifyingGlassIcon className="size-5" aria-hidden="true" />
      </button>
      <dialog
        ref={dialog}
        aria-label="Search"
        className="site-search fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-transparent p-0 text-gray-900 backdrop:bg-gray-900/60"
        onClick={(event) => {
          if (event.target === event.currentTarget) closeSearch();
        }}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          event.stopPropagation();
          closeSearch();
        }}
        onCancel={(event) => {
          event.preventDefault();
          closeSearch();
        }}
      >
        <div className="mx-auto mt-4 flex h-[min(32rem,calc(100dvh-2rem))] w-[calc(100%-2rem)] max-w-2xl flex-col overflow-hidden rounded-lg bg-white shadow-xl sm:mt-14 sm:h-[min(32rem,calc(100dvh-4.5rem))]">
          <form
            role="search"
            className="flex shrink-0 items-center gap-2 border-b border-gray-200 p-3"
            onSubmit={selectResult}
          >
            <div className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-md border border-gray-300 px-3 focus-within:border-brown-500 focus-within:ring-1 focus-within:ring-brown-500">
              <MagnifyingGlassIcon
                className="size-5 shrink-0 text-gray-500"
                aria-hidden="true"
              />
              <input
                ref={input}
                type="text"
                role="searchbox"
                inputMode="search"
                enterKeyHint="search"
                aria-label="Search the site"
                placeholder="Search…"
                value={query}
                autoComplete="off"
                className="min-w-0 flex-1 bg-transparent py-2 text-base text-gray-900 outline-none placeholder:text-gray-600"
                onChange={(event) => {
                  const value = event.target.value;
                  if (!value.trim()) setResponse(undefined);
                  setQuery(value);
                }}
                onKeyDown={(event) => {
                  if (
                    !current ||
                    !results?.length ||
                    !["ArrowDown", "ArrowUp"].includes(event.key)
                  )
                    return;
                  event.preventDefault();
                  const next =
                    event.key === "ArrowDown"
                      ? (active + 1) % results.length
                      : (active <= 0 ? results.length : active) - 1;
                  setActive(next);
                  resultsPane.current
                    ?.querySelectorAll("a")
                    [next]?.scrollIntoView({ block: "nearest" });
                }}
              />
            </div>
            <button
              type="button"
              aria-label="Close search"
              onClick={() => closeSearch()}
              className="flex min-h-11 shrink-0 items-center justify-center rounded-md px-2.5 text-sm font-medium text-gray-700 hover:bg-brown-100 hover:text-gray-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brown-500"
            >
              Close
            </button>
          </form>
          <div
            ref={resultsPane}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-gutter:stable]"
          >
            {results?.length ? (
              <>
                <span className="sr-only" role="status">
                  {results.length} results found.
                </span>
                <ul
                  key={`${response?.language}:${response?.query}`}
                  className="divide-y divide-gray-100"
                >
                  {results.map((result, index) => (
                    <li key={result.url}>
                      <Link
                        href={result.url}
                        prefetch={false}
                        onClick={() => closeSearch(false)}
                        className={`block px-4 py-3 text-gray-900 hover:bg-brown-100 hover:text-gray-900 hover:no-underline focus-visible:bg-brown-100 ${index === active ? "bg-brown-100" : ""}`}
                      >
                        <span className="block font-medium">
                          {result.title}
                        </span>
                        {result.pageTitle && (
                          <span className="block text-xs text-gray-600">
                            {result.pageTitle}
                          </span>
                        )}
                        {result.snippet && (
                          <span className="mt-1 line-clamp-2 text-sm text-gray-700">
                            {result.snippet}
                          </span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p
                className="px-4 py-6 text-center text-sm text-gray-600"
                role="status"
              >
                {message}
              </p>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
