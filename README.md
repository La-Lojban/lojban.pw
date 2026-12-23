# lojban.pw

Static [Next.js](https://nextjs.org/) site (export to `out/`) for Lojban courses, texts, and articles. Content lives under `data/`; the app code, `pages/`, and `public/` sit at the **repository root** next to `data/`.

## Requirements

- **Node.js** 24+ and **pnpm** 10.x (see `engines` and `packageManager` in [package.json](package.json))
- **Python 3** for the `pnpm start` static server
- **Docker** (optional) for the same environment as CI — see [Makefile](Makefile)

## Layout


| Path           | Role                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------ |
| `data/pages/`  | Markdown pages (bind-mounted to `md_pages/` in Docker)                                     |
| `data/assets/` | Images, audio, korpora TSVs (served as `/assets/`* via `public/assets` → `../data/assets`) |
| `data/config/` | Site copy shared with editors; keep in sync with [config/config.ts](config/config.ts)      |
| `data/DNS/`    | Static service files copied into `out/` on build                                           |
| `data/.cache/` | Build cache (e.g. PDF intermediates under `vreji/`)                                        |
| `lib/paths.js` | Resolves `data/*` paths locally and overlay paths under `/app` in Docker                   |


## Environment

Put secrets and overrides in a **repo-root** `.env`. Next.js loads `.env` from the project directory (the repo root), so no extra symlink is required.

## Commands

Install and run from the **repository root**:

```bash
pnpm install
pnpm dev          # Next dev server
pnpm build        # Full production build (korpora, Next export, sitemap, book PDFs, static copies)
pnpm build:test   # Lighter build used in CI (no full korpora/print pipeline)
pnpm start        # Serve `out/` on port 3000 (Python)
pnpm typecheck
pnpm korpora:cnino   # Optional: fetch spreadsheet TSVs into archive/ (see scripts/korpora.ts)
```

CI builds inside the Playwright Docker image (see [Dockerfile](Dockerfile)); the workflow bind-mounts the repo at `/app` and overlays `data/config`, `data/pages`, `data/assets`, and `node_modules` — see [.github/workflows/main.yml](.github/workflows/main.yml).

## Word meanings in parallel texts

Select a single Lojban cell under `/[lang]/texts/[slug]/` to see English meanings in reading order. Each `...` in a root definition stands for one place, in order. Use the arrow keys to move, Enter to reopen and Escape to dismiss. On touchscreens, tap another Lojban cell to read it. To copy several cells, choose **Select range** and tap the last cell.

The scrollable pane shows known combinations first, followed by the individual words in reading order. Consecutive repetitions share a row with a count. Written topic changes follow CLL §19.3. For example, `ni'o ×2` clears earlier pronoun and relation assignments and `ni'o ×3` also resets tense and attitude cues.

The reader loads one vocabulary file on the first Lojban cell selection in each text. All display languages share the same file for that text. `pnpm generate:learner` builds the files from [the learner dictionary](data/learner/) and every Lojban column, including hidden variants. The [generator](scripts/generate-learner.ts) records successful lookups during a pass through the reader and removes obsolete files. Next.js bundles the generated JSON as separate lazy chunks. The production, test and development scripts run the generator automatically. Rerun it after editing texts or glosses while the development server is running.

The reader uses the original spelling for lookup in all four display scripts. It checks whole words and text-specific readings before splitting joined particles. Following CLL §§4.3 and 4.6, it checks for consonant pairs across a y-hyphen so `pacyzu'e` stays one word even when the individual particles `pa cy zu'e` all have meanings. It does not parse sentences, infer missing arguments or guess unfamiliar compounds.

- [gismu.json](data/learner/gismu.json) - no annotations, keeps a few plain-English hints and checks place order and counts. Edit shorter wording in [the generator](scripts/learner-gismu.py). The two source rows for `mamta` share one entry. The CSV also contains the experimental particle `xa'o`.
- [cmavo.json](data/learner/cmavo.json) is edited directly. Its inventory and short glosses draw on `data/dictionaries/cmavo.tsv`, CLL chapter 20 and its linked sections, `archive/cmavo-dictionary.yml` and [Learn Lojban](data/pages/en/books/learn-lojban/1.md).
- [combinations.json](data/learner/combinations.json) uses space-separated keys for both joined and separated spellings. It draws on the 620 entries in `cmavo-compound.tsv`, with additional common expressions from CLL chapters 9, 11 and 14 and Learn Lojban. The lookup takes the longest known match at each position.
- [other.json](data/learner/other.json) adds short English meanings from the supplemental Lojban dictionaries, mainly `lujvo.tsv` and `fuhivla.tsv`. Older forms are marked. [experimental.json](data/learner/experimental.json) keeps experimental words separate.
- [usage.json](data/learner/usage.json) groups readings by reader slug. These are explanations of how the translation uses a word. They appear only in that text, with the label “in this text”. A short gloss may give just the sense used in the passage. It does not establish a complete place structure. When a word recurs across texts, give it one shared meaning in the dictionary. Put a more specific phrase in `combinations.json`. For example, `badytci` (`bandu` + `tutci`) is a protective device, and `badytci boxfo` is protective cloth such as a bandage.

[Place readings](data/learner/places.json) appear with combinations. For example, `se voksa` means “having a voice” and `te lisri` identifies the storyteller. The word list still shows the conversion particle and the original predicate separately. These short labels describe the original x2 through x5 places for adjacent SE + predicate pairs. They do not resolve the arguments of a sentence.

Run `python3 scripts/learner-places.py ../egglog-lojban` to regenerate the labels. The generator uses the learner roots’ place counts, selected `placekeyword_N` values from the gismu, lujvo, fu’ivla and experimental gismu TSVs, and [jbofihe place labels](data/assets/learner/jbofihe/places.dat). The latter come from [jbofihe](https://github.com/lojban/jbofihe) under [GPL version 2](data/assets/learner/jbofihe/COPYING). The adapted place dictionary is distributed under that license. The generator records the changes, including removal of headword markers, reconciliation of place numbers and new English labels. The bundled source copy omits trailing whitespace.

The site builds from the JSON alone. To refresh the roots and check particle coverage, run `python3 scripts/learner-gismu.py ../formalize-lojban-directory`. Run `pnpm exec tsx --test scripts/learner*.test.ts` for the lookup tests. With the dev server running, use `node scripts/check-learner-reader.mjs` for the browser tests. Set `CHROME_CHANNEL=chrome` to use installed Chrome.

## Docker dev shell

```bash
make build   # build image
make dev     # run container with repo mounted at /app, bash on exec
```

## Docs

Editor-facing notes: [docs/content-conventions.md](docs/content-conventions.md).