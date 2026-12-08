import Head from "next/head";
import { links, meta as defaults, site_title, site_url } from "../config/config";
import { absoluteUrl, normalizeCanonicalPath, ogLocaleFromLang } from "../lib/seo";

type Metadata = Record<string, string | undefined>;
type Alternate = { hreflang: string; href: string };
type JsonLd = Record<string, unknown>;

// Keep front matter fields used by components out of the document head.
const pageMetadata = [
  "robots",
  "keywords",
  "author",
  "og:type",
  "og:image:alt",
  "twitter:card",
  "twitter:image:alt",
] as const;

export default function Meta({
  meta = {},
  title,
  canonicalPath = "/",
  currentLanguage = "en",
  alternates,
  jsonLd,
  loadKatex,
}: {
  meta?: Metadata;
  title?: string;
  canonicalPath?: string;
  currentLanguage?: string;
  alternates?: Alternate[];
  jsonLd?: JsonLd | JsonLd[] | null;
  loadKatex?: boolean;
}) {
  const canonical = absoluteUrl(site_url, normalizeCanonicalPath(canonicalPath))!;
  const pageTitle = title || meta.title || meta["meta.title"] || site_title;
  const description =
    meta["meta.description"] || meta.description || meta["og:description"] ||
    meta["twitter:description"] || defaults.description;
  const socialImage = absoluteUrl(
    site_url, meta["og:image"] || meta.coverImage || "/assets/icons/lojbo-512.png"
  );
  const tags: Metadata = {
    ...defaults,
    viewport: "width=device-width, initial-scale=1, viewport-fit=cover",
    description,
    "og:title": meta["og:title"] || pageTitle,
    "og:description": meta["og:description"] || description,
    "og:url": canonical,
    "og:image": socialImage,
    "og:locale": ogLocaleFromLang(currentLanguage),
    "twitter:title": meta["twitter:title"] || pageTitle,
    "twitter:description": meta["twitter:description"] || description,
    "twitter:url": canonical,
    "twitter:image": absoluteUrl(site_url, meta["twitter:image"]) ?? socialImage,
  };

  for (const key of pageMetadata) {
    const value = meta[key] || meta[`meta.${key}`];
    if (value) tags[key] = value;
  }

  const alternateLinks = new Map(alternates?.map(({ hreflang, href }) => [hreflang, href]));
  if (alternateLinks.size) {
    alternateLinks.set(currentLanguage, canonical);
    const fallbackLanguage = [...alternateLinks.keys()].sort()[0];
    const fallback = alternateLinks.get("en") ?? alternateLinks.get(fallbackLanguage)!;
    alternateLinks.set("x-default", fallback);
  }
  const ogLocaleAlternates = new Set(
    [...alternateLinks.keys()]
      .filter((lang) => lang !== currentLanguage && lang !== "x-default")
      .map(ogLocaleFromLang)
  );
  const jsonLdBlocks = Array.isArray(jsonLd) ? jsonLd : jsonLd ? [jsonLd] : [];
  const font = currentLanguage === "orv" ? "Monomakh-Regular" : "LinLibertine_R";

  return (
    <Head>
      <title>{pageTitle}</title>
      <link rel="canonical" href={canonical} />
      {[...alternateLinks].map(([language, href]) => (
        <link key={`alternate-${language}`} rel="alternate" hrefLang={language} href={href} />
      ))}
      {Object.entries(tags).map(([key, value]) => value ? (
        <meta
          key={key}
          {...(key.startsWith("og:") ? { property: key } : { name: key })}
          content={value}
        />
      ) : null)}
      {[...ogLocaleAlternates].map((loc) => (
        <meta key={`og-locale-${loc}`} property="og:locale:alternate" content={loc} />
      ))}
      {jsonLdBlocks.map((data, index) => (
        <script
          key={`jsonld-${index}`}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
        />
      ))}
      {links.filter(({ rel }) => rel !== "manifest").map(({ rel, type, sizes, href, color }) => (
        <link key={href + rel} rel={rel} type={type} sizes={sizes} href={href} color={color} />
      ))}
      <link
        rel="preload"
        href={`/assets/fonts/${font}.woff2`}
        as="font"
        type="font/woff2"
        crossOrigin="anonymous"
      />
      {loadKatex ? (
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/npm/katex@0.16.0/dist/katex.min.css"
          integrity="sha384-Xi8rHCmBmhbuyyhbI88391ZKP2dmfnOl4rT9ZfRI7mLTdk1wblIUnrIq35nqwEvC"
          crossOrigin="anonymous"
        />
      ) : null}
    </Head>
  );
}
