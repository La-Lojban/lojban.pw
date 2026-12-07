import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { MagnifyingGlassIcon } from "@heroicons/react/24/solid";

type SearchResult = {
  title: string;
  pageTitle?: string;
  url: string;
  snippet: string;
};

type LoadMessage =
  | { type: "ready" | "error" }
  | { type: "loading"; progress: number | null };

type LoadState = LoadMessage | { type: "idle" };

type SearchResponse =
  | LoadMessage
  | { type: "results"; id: number; results?: SearchResult[] };

export function SiteSearch({
  currentLanguage,
  buttonClassName,
}: {
  currentLanguage: string;
  buttonClassName: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const worker = useRef<Worker | null>(null);
  const requestId = useRef(0);
  const pending = useRef<{
    id: number;
    query: string;
    language: string;
  } | null>(null);
  const resultsPane = useRef<HTMLDivElement>(null);
  const [loadState, setLoadState] = useState<LoadState>({ type: "idle" });
  const [retryCount, setRetryCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [response, setResponse] = useState<{
    query: string;
    language: string;
    results?: SearchResult[];
  }>();
  const [active, setActive] = useState(-1);
  const searchQuery = query.trim();

  const getWorker = useCallback(() => {
    if (worker.current) return worker.current;
    const searchWorker = new Worker("/search-worker.js");
    worker.current = searchWorker;
    searchWorker.onmessage = ({ data }: MessageEvent<SearchResponse>) => {
      if (data.type !== "results") {
        setLoadState(data);
        return;
      }
      const request = pending.current;
      if (request?.id !== data.id) return;
      setResponse({
        query: request.query,
        language: request.language,
        results: data.results,
      });
      setActive(-1);
      resultsPane.current?.scrollTo(0, 0);
    };
    searchWorker.onerror = () => {
      searchWorker.terminate();
      worker.current = null;
      setLoadState({ type: "error" });
    };
    return searchWorker;
  }, []);

  const preload = useCallback(() => {
    setLoadState((state) =>
      state.type === "error" ? { type: "loading", progress: null } : state,
    );
    try {
      getWorker().postMessage({ type: "preload" });
    } catch {
      setLoadState({ type: "error" });
    }
  }, [getWorker]);

  useEffect(() => {
    let cancelScheduledLoad: (() => void) | undefined;
    const schedule = () => {
      if (typeof window.requestIdleCallback === "function") {
        const idle = window.requestIdleCallback(preload, { timeout: 1500 });
        cancelScheduledLoad = () => window.cancelIdleCallback(idle);
      } else {
        const timer = window.setTimeout(preload, 250);
        cancelScheduledLoad = () => window.clearTimeout(timer);
      }
    };

    if (document.readyState === "complete") schedule();
    else window.addEventListener("load", schedule, { once: true });

    return () => {
      window.removeEventListener("load", schedule);
      cancelScheduledLoad?.();
      worker.current?.terminate();
      worker.current = null;
    };
  }, [preload]);

  useEffect(() => {
    if (!open || !searchQuery) return;

    const id = ++requestId.current;
    pending.current = { id, query: searchQuery, language: currentLanguage };
    const timer = window.setTimeout(() => {
      try {
        getWorker().postMessage({
          type: "query",
          id,
          query: searchQuery,
          currentLanguage,
        });
      } catch {
        setLoadState({ type: "error" });
      }
    }, 120);

    return () => {
      window.clearTimeout(timer);
      pending.current = null;
    };
  }, [open, searchQuery, currentLanguage, retryCount, getWorker]);

  const openSearch = useCallback(() => {
    const element = dialog.current;
    if (!element || element.open) return;
    element.showModal();
    input.current?.focus();
    setOpen(true);
    preload();
  }, [preload]);

  const closeSearch = useCallback((restoreFocus = true) => {
    dialog.current?.close();
    pending.current = null;
    setOpen(false);
    setQuery("");
    setResponse(undefined);
    setActive(-1);
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  }, []);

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
  }, [closeSearch, openSearch]);

  const results = searchQuery ? response?.results : undefined;
  const current =
    response?.query === searchQuery && response.language === currentLanguage;
  const loading = loadState.type === "idle" || loadState.type === "loading";
  const progress = loadState.type === "loading" ? loadState.progress : null;
  const failed = loadState.type === "error" || (current && !response?.results);
  const message = !searchQuery
    ? "Type to search the site."
    : current
      ? "No results found."
      : "Searching…";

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
        className={buttonClassName}
      >
        <MagnifyingGlassIcon className="size-6" aria-hidden="true" />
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
            {loading ? (
              <div className="mx-auto max-w-xs px-4 py-6 text-center text-sm text-gray-600">
                <p>
                  {progress === 100 ? "Preparing search…" : "Loading search…"}
                  {progress !== null && progress < 100 && (
                    <span className="ml-2 tabular-nums">{progress}%</span>
                  )}
                </p>
                <div
                  role="progressbar"
                  aria-label="Search download"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progress ?? undefined}
                  className="mt-2 h-2 w-full overflow-hidden rounded-full bg-brown-100"
                >
                  <div
                    className={`h-full rounded-full bg-brown-600 ${progress === null ? "w-1/3 motion-safe:animate-pulse" : ""}`}
                    style={
                      progress === null ? undefined : { width: `${progress}%` }
                    }
                  />
                </div>
              </div>
            ) : failed ? (
              <div className="px-4 py-6 text-center text-sm text-gray-700">
                <p role="status">Search couldn’t load.</p>
                <button
                  type="button"
                  className="mt-2 rounded-md bg-brown-100 px-3 py-2 font-medium text-brown-900 hover:bg-brown-200"
                  onClick={() => {
                    worker.current?.terminate();
                    worker.current = null;
                    setResponse(undefined);
                    preload();
                    setRetryCount((count) => count + 1);
                  }}
                >
                  Retry
                </button>
              </div>
            ) : results?.length ? (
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
