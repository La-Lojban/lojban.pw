/**
 * Korpora texts: one shared template; body comes from CSV or TSV in `data/assets/korpora-tsv/`
 * and optional `data/assets/korpora-tsv/<slug>.md` preamble.
 */
import { useMemo } from "react";
import { useOrthography } from "../../../lib/korpora/useOrthography";
import ErrorPage from "next/error";
import { useRouter } from "next/router";
import PostBody from "../../../components/post-body";
import Layout from "../../../components/layout";
import type { LanguageOption } from "../../../components/header";
import { PageTocSidebar } from "../../../components/page-toc-sidebar";
import { getHeaderPosts, getStaticPostCatalog, Items } from "../../../lib/api";
import markdownToHtml from "../../../lib/markdownToHtml";
import {
  loadProcessedCorpus,
  buildKorporaReader,
  getCorpusPostFields,
  getCorpusTranslationLanguages,
  langKeyFromShort,
  getPreambleMdPath,
  listKorporaBasenames,
  shortFromLangKey,
  korporaLanguageKeys,
  resolveKorporaDisplayTitle,
  resolveKorporaAuthorLine,
  resolveKorporaCoverImage,
  resolveKorporaDescriptionLine,
  readKorporaPreambleBodyMarkdown,
} from "../../../lib/korpora/corpusCore";
import { TPost } from "../../../types/post";
import { GalleryImg } from "../../../types/gallery-img";
import { TocItem } from "../../../types/toc";
import { site_description, site_title, site_url } from "../../../config/config";
import { retainStringValues } from "../../../lib/utils";
import {
  absoluteUrl,
  articleJsonLd,
  breadcrumbJsonLd,
  organizationJsonLd,
  webSiteJsonLd,
} from "../../../lib/seo";

const siteSection = "books";

const tw = {
  shell: "korpora-text-page mx-auto pb-6 max-w-7xl px-4 sm:px-6 flex flex-row flex-wrap",
} as const;

type PageParams = { lang: string; korporaSlug: string };

export default function KorporaTextPage({
  post,
  languageOptions,
  siblingPosts,
  reader,
  currentLanguage,
  canonicalPath,
  indexBreadcrumb,
  hasMath,
}: {
  post: TPost;
  languageOptions: LanguageOption[];
  siblingPosts: Items[];
  reader: ReturnType<typeof buildKorporaReader>;
  currentLanguage: string;
  canonicalPath: string;
  indexBreadcrumb: { name: string; url: string };
  hasMath?: boolean;
}) {
  const orthography = useOrthography();
  const router = useRouter();
  if (!router.isFallback && !post?.slug) return <ErrorPage statusCode={404} />;

  const pathBase = router.asPath.replace(/#.*/, "");
  const toc_list: TocItem[] = useMemo(
    () =>
      (post?.toc ?? []).map((i: { depth: unknown; value: string; id: string }) => ({
        depth: parseInt(String(i.depth), 10),
        name: i.value,
        url: `${pathBase}#${i.id}`,
      })),
    [post?.toc, pathBase]
  );
  const hasToc = toc_list.length > 5;

  const title_core = post["meta.title"] ?? post.title;
  const title = useMemo(
    () => `${title_core} | ${site_title}`,
    [title_core]
  );

  const translations = languageOptions.some(({ language }) => language === currentLanguage)
    ? languageOptions
    : [];
  const alternates = translations.map(({ language, fullPath }) => ({
    hreflang: language,
    href: absoluteUrl(site_url, `/${fullPath}/`)!,
  }));

  const jsonLd = useMemo(() => {
    const canonical = absoluteUrl(site_url, canonicalPath)!;
    const bc = breadcrumbJsonLd([indexBreadcrumb, { name: title_core, url: canonical }]);
    return [
      webSiteJsonLd({
        name: site_title,
        url: site_url,
        description: site_description,
      }),
      organizationJsonLd({ name: site_title, url: site_url }),
      articleJsonLd({
        headline: title_core,
        url: canonical,
        datePublished: post.date,
        authorName: post.author?.name,
      }),
      ...(bc ? [bc] : []),
    ];
  }, [canonicalPath, indexBreadcrumb, post, title_core]);

  return (
    <Layout
      orthography={orthography}
      meta={{
        ...retainStringValues(post, ["content", "fullPath"]),
        title,
        "og:type": "article",
      }}
      toc={post?.toc}
      path={pathBase}
      allPosts={siblingPosts}
      currentLanguage={currentLanguage}
      canonicalPath={canonicalPath}
      languageOptions={languageOptions}
      post={post}
      siteSection={siteSection}
      title={title}
      alternates={alternates}
      jsonLd={jsonLd}
      loadKatex={hasMath}
    >
      <div className={tw.shell}>
        <PostBody
          post={{ ...post, title: title_core }}
          hasToc={hasToc}
          siteSection={siteSection}
          suppressPdfLink={false}
          reader={reader}
          orthography={orthography.value}
        />
        {hasToc ? <PageTocSidebar items={toc_list} /> : null}
      </div>
    </Layout>
  );
}

export async function getStaticProps({
  params,
}: {
  params: PageParams;
}) {
  const data = loadProcessedCorpus(params.korporaSlug);
  if (!data) {
    return { notFound: true };
  }

  const langKey = langKeyFromShort(params.lang);
  const reader = buildKorporaReader(data, langKey);
  const { languageSummary } = reader;
  const meta = getCorpusPostFields(data, langKey);
  const pageTitle = resolveKorporaDisplayTitle(params.korporaSlug, meta.title);
  const authorName = resolveKorporaAuthorLine(params.korporaSlug, meta.author);
  const descriptionLine = [pageTitle, authorName, languageSummary].filter(Boolean).join(" | ");

  const preamblePath = getPreambleMdPath(params.korporaSlug);
  let preambleHtml = "";
  let toc: Awaited<ReturnType<typeof markdownToHtml>>["toc"] = [];
  let imgs: Awaited<ReturnType<typeof markdownToHtml>>["imgs"] = [];
  let hasMath = false;

  const preambleMd = readKorporaPreambleBodyMarkdown(params.korporaSlug);
  if (preambleMd.length > 0) {
    const conv = await markdownToHtml({
      content: preambleMd,
      fullPath: preamblePath,
    });
    preambleHtml = conv.text;
    toc = conv.toc;
    imgs = conv.imgs;
    hasMath = conv.hasMath;
  }

  const coverImage =
    resolveKorporaCoverImage(params.korporaSlug) ?? meta.ogImage ?? "";

  const post: TPost = {
    slug: [params.lang, "texts", params.korporaSlug],
    title: pageTitle,
    "meta.title": pageTitle,
    "meta.type": "korpora",
    "meta.description": descriptionLine,
    "meta.keywords": [pageTitle, languageSummary].join(", "),
    "meta.author": authorName,
    "meta.priority": meta.priority,
    date: "",
    coverImage,
    author: { name: authorName, picture: "" },
    excerpt: resolveKorporaDescriptionLine(params.korporaSlug, meta.description),
    content: preambleHtml,
    toc,
    imgs: imgs as GalleryImg[],
    ...(coverImage ? { "og:image": coverImage } : {}),
  };

  const allPosts = await getStaticPostCatalog();

  const shortSlug = `texts/${params.korporaSlug}`;
  const languageOptions = getCorpusTranslationLanguages(data).map((language) => ({
    language,
    fullPath: `${language}/${shortSlug}`,
  }));
  const languages = languageOptions.map(({ language }) => language);
  const preferred = languages.includes(params.lang)
    ? params.lang
    : languages.includes("en") ? "en" : languages[0] ?? "en";
  const textIndexes = allPosts.filter(({ slug }) => slug.length === 2 && slug[1] === "texts");
  const index = textIndexes.find(({ slug }) => slug[0] === params.lang)
    ?? textIndexes.find(({ slug }) => slug[0] === "en");
  const indexBreadcrumb = {
    name: typeof index?.title === "string" ? index.title : "Texts",
    url: absoluteUrl(site_url, `/${index?.slug.join("/") ?? "en/texts"}/`)!,
  };
  const siblingPosts = getHeaderPosts(allPosts, params.lang);

  return {
    props: {
      post,
      languageOptions,
      siblingPosts,
      reader,
      currentLanguage: params.lang,
      canonicalPath: `/${preferred}/${shortSlug}/`,
      indexBreadcrumb,
      hasMath,
    },
  };
}

export async function getStaticPaths() {
  const basenames = listKorporaBasenames();
  const shorts = korporaLanguageKeys.map((k) => shortFromLangKey(k));

  const paths: { params: PageParams }[] = [];
  for (const basename of basenames) {
    for (const lang of shorts) {
      paths.push({ params: { lang, korporaSlug: basename } });
    }
  }

  return { paths, fallback: false };
}
