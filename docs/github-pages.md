# Deploying to GitHub Pages

The site is a static Next.js export and deploys to GitHub Pages via GitHub Actions.

## 1. Enable GitHub Pages from Actions

1. Open your repo on GitHub → **Settings** → **Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions** (not “Deploy from a branch”).
3. Save. No need to pick a branch; the workflow will deploy when it runs.

## 2. Deploy

- **Automatic:** Push to the `main` branch. The workflow builds and deploys.
- **Scheduled:** The workflow also runs every 3 days (cron).
- **Manual:** **Actions** → **CI/CD with Docker** → **Run workflow** → **Run workflow**.

After a successful run, the **deploy** job publishes the artifact. The site URL is shown in the job summary and is usually:

`https://<username>.github.io/<repo>/`  
or, for a custom domain, whatever you set in **Settings → Pages**.

## 3. What the workflow does

1. **Build:** Checks out the repo, builds the app in Docker (runs `pnpm cicd`: full build, PDFs, copies static output to a single directory).
2. **Search index:** Generates `search-index.json` from the exported pages and includes it in the deployment.
3. **Upload:** Uploads that directory as the GitHub Pages artifact.
4. **Deploy:** The `deploy-pages` action publishes it.

The workflow already has `contents: read`, `pages: write`, and `id-token: write`.

## Site search

The browser searches a static index in a Web Worker using [vector scoring adapted from `ssg-search`](https://github.com/sebastienrousseau/static-site-generator/tree/56081ea8a11eccdb054e50b8b7b203a8726cf929/crates/ssg-search). It embeds queries with the same [multilingual Model2Vec model](https://huggingface.co/univo-models/static-similarity-mrl-multilingual-int8-128/tree/ee7c2cb71e6948246b2bf45ef47083d215d69f2a) used to index rendered pages. Results in the current language come first, with exact matches taking priority within each group. The index and model are hosted with the site. The browser preloads them after the page finishes loading and shows download progress if a visitor opens search first.

The index generator downloads and verifies the pinned model files on the first build and caches them in `tmp/search-model/`. Subsequent builds can use the cached files offline.

Run `pnpm search-index` to rebuild the index from an existing `out/` export. `pnpm dev` builds a local index from Markdown at startup.
