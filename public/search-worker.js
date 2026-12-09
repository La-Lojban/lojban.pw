// Full-text matching adapted from SSG's src/plugins/search.rs and vector
// scoring from crates/ssg-search. See search-worker.LICENSE.txt.
// SPDX-License-Identifier: MIT

let searchPromise;
let latestRequestId;

function normalize(text) {
  return text
    .normalize("NFD")
    .replace(/([aeiouy])\u0301/gi, "$1")
    .normalize("NFC")
    .replace(/·/g, ".")
    .toLowerCase()
    .replace(/\u2019/g, "'");
}

function reportDownload(signal) {
  const received = new Map();
  let sizes;
  let previous = null;

  function report() {
    if (!sizes || signal.aborted) return;
    const total = Object.values(sizes).reduce((sum, bytes) => sum + bytes, 0);
    if (!total) return;
    const loaded = Object.entries(sizes).reduce(
      (sum, [name, bytes]) => sum + Math.min(bytes, received.get(name) ?? 0),
      0,
    );
    const progress = Math.floor((loaded / total) * 100);
    if (progress === previous) return;
    previous = progress;
    self.postMessage({ type: "loading", progress });
  }

  self.postMessage({ type: "loading", progress: null });
  // The manifest holds uncompressed sizes, matching the bytes Fetch streams.
  fetch("search-data/downloads.json", { signal })
    .then((response) => (response.ok ? response.json() : null))
    .then((manifest) => {
      sizes = manifest;
      report();
    })
    .catch(() => {});

  return async function fetchAsset(url) {
    const response = await fetch(url, { signal });
    if (!response.ok)
      throw new Error(`Search asset ${url}: HTTP ${response.status}`);
    if (!response.body) return response;
    return new Response(
      response.body.pipeThrough(
        new TransformStream({
          transform(chunk, controller) {
            received.set(url, (received.get(url) ?? 0) + chunk.byteLength);
            report();
            controller.enqueue(chunk);
          },
        }),
      ),
    );
  };
}

async function loadModel(fetchAsset) {
  const engine = await import("./search-semantic.mjs");
  const base = engine.modelAssets;
  const [{ Tokenizer }, config, weights] = await Promise.all([
    import(`./${base}/tokenizers.mjs`),
    fetchAsset(`${base}/tokenizer.json`).then((response) => response.json()),
    fetchAsset(`${base}/model.bin`).then((response) => response.arrayBuffer()),
  ]);
  return {
    ...engine,
    embed: engine.createEncoder(Tokenizer, config, new Int8Array(weights)),
  };
}

function loadSearch() {
  if (searchPromise) return searchPromise;
  const controller = new AbortController();
  const fetchAsset = reportDownload(controller.signal);
  searchPromise = Promise.all([
    fetchAsset("search-index.json").then((response) => response.json()),
    loadModel(fetchAsset),
  ])
    .then(([{ entries, content, semantic }, model]) => {
      if (semantic.assets !== model.modelAssets)
        throw new Error("Search model version mismatch");
      const vectors = Int8Array.from(atob(semantic.vectors), (char) =>
        char.charCodeAt(0),
      );
      if (vectors.length !== entries.length * model.dimensions) {
        throw new Error("Search embeddings do not match the index");
      }

      const searchableContent = content.map(normalize);
      const previews = new Map();
      for (const entry of entries) {
        const body = content[entry.content];
        if (!body) continue;
        const page = entry.url.split("#", 1)[0];
        if (!previews.has(page)) previews.set(page, body);
      }
      return {
        model,
        vectors,
        previews,
        entries: entries.map((entry) => ({
          ...entry,
          content: content[entry.content],
          language: entry.url.split("/")[1],
          searchableTitle: normalize(entry.title),
          searchableHeadings: entry.headings.map(normalize),
          searchableContent: searchableContent[entry.content],
        })),
      };
    })
    .then((index) => {
      controller.abort();
      self.postMessage({ type: "ready" });
      return index;
    })
    .catch((error) => {
      controller.abort();
      searchPromise = undefined;
      self.postMessage({ type: "error" });
      throw error;
    });
  return searchPromise;
}

function compareHits(left, right) {
  return (
    Number(right.local) - Number(left.local) ||
    right.lexical - left.lexical ||
    right.similarity - left.similarity
  );
}

function search({ entries, model, vectors, previews }, query, currentLanguage) {
  const needle = normalize(query).replace(/\s+/g, " ").trim();
  if (!needle) return [];

  const similarities = model.scoreVectors(
    model.embed(needle, { query: true }),
    vectors,
  );
  const bestSimilarity = similarities.reduce(
    (best, score) => Math.max(best, score),
    0,
  );
  // Keep weak matches out, even when the corpus has no exact match.
  const minimumSimilarity = Math.max(0.29, bestSimilarity - 0.15);
  const hits = new Map();

  for (const [index, entry] of entries.entries()) {
    const position = entry.searchableContent.indexOf(needle);
    const lexical =
      10 * Number(entry.searchableTitle.includes(needle)) +
      5 * Number(position >= 0) +
      3 *
        Number(
          entry.searchableHeadings.some((heading) => heading.includes(needle)),
        );
    const similarity = similarities[index];
    if (!lexical && similarity < minimumSimilarity) continue;

    const local = entry.language === currentLanguage;
    const hit = {
      entry,
      position,
      lexical,
      similarity,
      local,
    };
    const previous = hits.get(entry.url);
    if (!previous || compareHits(hit, previous) < 0) hits.set(entry.url, hit);
  }

  const words = needle.split(" ").filter((word) => word.length >= 4);
  const seen = new Set();
  const results = [];
  for (const { entry, position } of [...hits.values()].sort(compareHits)) {
    // Whole-book and chapter URLs can point to the same rendered passage.
    const preview = entry.content || previews.get(entry.url) || "";
    const passage = `${entry.language}\n${entry.title}\n${preview}`;
    if (seen.has(passage)) continue;
    seen.add(passage);

    // Look for a query word when semantic retrieval found no verbatim phrase.
    const searchablePreview = entry.content
      ? entry.searchableContent
      : normalize(preview);
    const match =
      position >= 0
        ? position
        : (words
            .map((word) => searchablePreview.indexOf(word))
            .find((offset) => offset >= 0) ?? 0);
    const start = Math.max(0, match - 50);
    const end = match + 150;
    const snippet = `${start > 0 ? "…" : ""}${preview.slice(start, end)}${end < preview.length ? "…" : ""}`;
    results.push({
      title: entry.title,
      pageTitle: entry.pageTitle,
      url: entry.url,
      snippet,
    });
    if (results.length === 20) break;
  }
  return results;
}

self.onmessage = async ({ data: { type, id, query, currentLanguage } }) => {
  if (type === "preload") {
    // Starting a query while this is pending reuses the same download.
    await loadSearch().catch(() => {});
    return;
  }
  latestRequestId = id;
  try {
    const index = await loadSearch();
    if (id === latestRequestId)
      self.postMessage({
        type: "results",
        id,
        results: search(index, query, currentLanguage),
      });
  } catch {
    if (id === latestRequestId) self.postMessage({ type: "results", id });
  }
};
