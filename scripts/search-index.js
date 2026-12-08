// Generate the search index from exported pages, with a Markdown fallback for next dev.
const fs = require("node:fs");
const path = require("node:path");
const matter = require("gray-matter");
const { parse } = require("node-html-parser");
const { unified } = require("unified");
const remarkParse = require("remark-parse").default;
const remarkGfm = require("remark-gfm").default;
const remarkMath = require("remark-math").default;
const remarkRehype = require("remark-rehype").default;
const rehypeStringify = require("rehype-stringify").default;
const { getMdPagesPath } = require("../lib/paths");
const { buildSemanticIndex } = require("./search-model.mjs");

const development = process.argv.includes("--dev");
const root = development ? getMdPagesPath() : "out";
const destination = development
  ? "public/search-index.json"
  : "out/search-index.json";
const entries = [];
// Corpus pages often share identical text across many language routes.
const contentIds = new Map();
const maxContentLength = 5000; // Per entry, following the upstream SSG index.
const chunkPattern = new RegExp(
  `.{1,${maxContentLength}}(?:\\s|$)|.{1,${maxContentLength}}`,
  "gu",
);
const markdown = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkMath)
  .use(remarkRehype, { handlers: { math: () => null, inlineMath: () => null } })
  .use(rehypeStringify);

function plainSearchText(text) {
  // Escaped source examples and malformed markup can survive the HTML-to-text pass.
  return text
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<\/?([A-Za-z][\w-]*)(?:\s+[^<>]*?)?\s*\/?>/g, (markup, tag) =>
      markup === `<${tag}>` && /^[A-Z]/.test(tag) ? markup : "",
    )
    .replace(/!?\[([^\]\n]+)\]\((?:https?:\/\/[^\s)]*\)?|[^()\n]*\))/g, "$1")
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, "")
    .replace(/#{2,6}(?=\s)/g, " ")
    .replace(/\*{2,}|_{2,}|~{2,}|`+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function addEntry({ title, pageTitle, url, headings, content }) {
  // Chunk long sections so matches remain discoverable beyond the first 5,000 characters.
  const plainText = plainSearchText(content);
  const plainTitle =
    plainSearchText(title) || (pageTitle && plainSearchText(pageTitle)) || url;
  const plainPageTitle = pageTitle && plainSearchText(pageTitle);
  const plainHeadings = headings.map(plainSearchText).filter(Boolean);
  const chunks = plainText.match(chunkPattern) ?? [""];
  for (const chunk of chunks) {
    const body = chunk.trim();
    if (!contentIds.has(body)) contentIds.set(body, contentIds.size);
    entries.push({
      title: plainTitle,
      pageTitle: plainPageTitle,
      url,
      headings: plainHeadings,
      content: contentIds.get(body),
    });
  }
}

function indexPage(url, document, preferredTitle) {
  const main = document.querySelector("#main-content");
  if (!main || document.querySelector('meta[http-equiv="refresh"]')) return;

  for (const node of main.querySelectorAll(
    "script, style, noscript, nav, pre, .katex, .in-heading.hash, [hidden], [aria-hidden=true]",
  )) {
    node.remove();
  }

  const mainHeading = main.querySelector("h1");
  const pageTitle =
    preferredTitle ||
    mainHeading?.text.trim() ||
    document.querySelector("title")?.text.trim() ||
    url;
  mainHeading?.remove();
  const headings = main.querySelectorAll("h2, h3, h4, h5, h6");
  addEntry({
    title: pageTitle,
    url,
    headings: headings.map((heading) => heading.text.trim()),
    content: "",
  });

  let section = { title: pageTitle, url, headings: [], text: [] };
  function flushSection() {
    if (!section.text.length) return;
    const { title, url, headings, text } = section;
    addEntry({
      title,
      pageTitle: title === pageTitle ? undefined : pageTitle,
      url,
      headings,
      content: text.join(""),
    });
  }

  function collectText(node) {
    if (node.nodeType === 3) {
      section.text.push(node.text);
    } else if (/^H[2-6]$/.test(node.tagName) && node.id && node.text.trim()) {
      flushSection();
      const heading = node.text.trim();
      section = {
        title: heading,
        url: `${url}#${encodeURIComponent(node.id)}`,
        headings: [heading],
        text: [],
      };
    } else {
      const block =
        /^(?:ADDRESS|ARTICLE|BLOCKQUOTE|BR|DD|DIV|DL|DT|FIGCAPTION|FIGURE|H[1-6]|HR|LI|OL|P|PRE|SECTION|TABLE|TD|TH|TR|UL)$/.test(
          node.tagName,
        );
      if (block) section.text.push(" ");
      for (const child of node.childNodes) collectText(child);
      if (block) section.text.push(" ");
    }
  }

  collectText(main);
  flushSection();
}

function indexFile(relativePath, source) {
  const slug = relativePath.split(path.sep);
  if (development) slug[slug.length - 1] = slug.at(-1).slice(0, -3);
  else slug.pop();
  const url = "/" + slug.map(encodeURIComponent).join("/") + "/";
  if (!development) {
    const document = parse(source);
    const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute("href");
    if (canonical && new URL(canonical).pathname !== url) return;
    indexPage(url, document);
    return;
  }

  const { data, content } = matter(source);
  // Included chapters are already indexed at their own URLs.
  const html = markdown.processSync(
    content.replace(/^\s*@include\s+"[^"]+"\s*$/gm, ""),
  );
  indexPage(
    url,
    parse(`<main id="main-content">${html}</main>`),
    typeof data.title === "string" ? data.title : undefined,
  );
}

for (const file of fs.readdirSync(root, { withFileTypes: true })) {
  if (
    !file.isDirectory() ||
    file.name.startsWith(".") ||
    (!development && ["_next", "assets"].includes(file.name))
  )
    continue;

  const folder = path.join(root, file.name);
  for (const item of fs.readdirSync(folder, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (
      !item.isFile() ||
      !(development ? item.name.endsWith(".md") : item.name === "index.html")
    )
      continue;

    const filename = path.join(item.parentPath, item.name);
    const source = fs.readFileSync(filename, "utf8");
    indexFile(path.relative(root, filename), source);
  }
}

if (!entries.length)
  throw new Error(`No pages found for the search index in ${root}`);
async function writeIndex() {
  const directory = path.dirname(destination);
  const content = [...contentIds.keys()];
  const semantic = await buildSemanticIndex(entries, content, directory);
  if (!development) {
    for (const file of [
      "search-worker.js",
      "search-semantic.mjs",
      "search-worker.LICENSE.txt",
    ]) {
      fs.copyFileSync(path.join("public", file), path.join(directory, file));
    }
  }
  const temporaryPath = `${destination}.${process.pid}.tmp`;
  const indexJson = JSON.stringify({ entries, content, semantic });
  fs.writeFileSync(temporaryPath, indexJson);
  fs.renameSync(temporaryPath, destination);

  const sizes = { "search-index.json": Buffer.byteLength(indexJson) };
  for (const file of ["model.bin", "tokenizer.json"]) {
    const asset = `${semantic.assets}/${file}`;
    sizes[asset] = fs.statSync(path.join(directory, asset)).size;
  }
  const manifest = path.join(directory, "search-data", "downloads.json");
  const temporaryManifest = `${manifest}.${process.pid}.tmp`;
  fs.writeFileSync(temporaryManifest, JSON.stringify(sizes));
  fs.renameSync(temporaryManifest, manifest);
  console.log(`Indexed ${entries.length} entries in ${destination}`);
}

writeIndex().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
