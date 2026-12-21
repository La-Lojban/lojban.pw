/**
 * SFC-style layout (dependency order: styles → markup → script):
 *   STYLES — Tailwind fragments
 *   MARKUP — presentational pieces
 *   SCRIPT — data + composition
 */
import dynamic from "next/dynamic";
import Image from "next/image";
import { useMemo, type ReactNode } from "react";
import PostHeader from "../components/post-header";
import { buildDOMFromJSONBasic } from "../lib/json2react";
import { PostProps } from "../types/post";
import { defaultOrthography, type Orthography } from "../lib/korpora/orthography";
import { renderKorporaReader, type KorporaReader } from "../lib/korpora/readerHtml";
import AllStories from "./all-stories";

const KorporaTableClient = dynamic(() => import("./korpora-table-client"), { ssr: false });

// -----------------------------------------------------------------------------
// STYLES
// -----------------------------------------------------------------------------
function articleShellClass(hasToc: boolean) {
  return `mb-8 mt-3 mx-auto w-full ${
    hasToc ? "md:w-3/5 " : ""
  }bg-gray-100`;
}

// -----------------------------------------------------------------------------
// MARKUP
// -----------------------------------------------------------------------------
/** Maps `cover.webp` → `cover-hero.webp` (see `pnpm generate:cover-heroes`). */
function coverHeroScreenSrc(original: string) {
  return original.replace(/\.(webp|png|jpe?g)$/i, "-hero.webp");
}

function ContentWrapperClasses({ isBookPath }: { isBookPath: boolean }) {
  return (
    <div
      className={["simple_blockquotes", "lojbo", isBookPath ? "cukta" : null]
        .filter(Boolean)
        .join(" ")}
    />
  );
}

function ArticleShell({
  hasToc,
  bookPrintRoot,
  bookMainPage,
  children,
}: {
  hasToc: boolean;
  bookPrintRoot?: boolean;
  bookMainPage?: boolean;
  children: ReactNode;
}) {
  const shellClass = [
    articleShellClass(hasToc),
    bookPrintRoot ? "book-print-root" : null,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <div
      className={shellClass}
      {...(bookMainPage ? { "data-book-main": "true" } : {})}
    >
      {children}
    </div>
  );
}

function BookPdfCover({ post }: { post: PostProps<unknown>["post"] }) {
  const titleLine = post["meta.title"] ?? post.title;
  const description =
    post["meta.description"] ||
    (post as { description?: string }).description ||
    post.excerpt ||
    "Lojban book edition";
  return (
    <section className="book-print-cover" aria-hidden>
      <div className="book-print-cover__backdrop" />
      <div className="book-print-cover__inner">
        {post.coverImage ? (
          <picture>
            <source media="print" srcSet={post.coverImage} />
            <Image
              src={coverHeroScreenSrc(post.coverImage)}
              alt={`${titleLine} cover`}
              width={900}
              height={1200}
              sizes="(max-width: 56rem) 90vw, 20rem"
              priority
              className="book-print-cover__image"
            />
          </picture>
        ) : null}
        <h1 className="book-print-cover__title">{titleLine}</h1>
        <p className="book-print-cover__description">{description}</p>
      </div>
    </section>
  );
}

// -----------------------------------------------------------------------------
// SCRIPT
// -----------------------------------------------------------------------------
function PostBody({
  post,
  setState,
  hasToc,
  posts,
  lang,
  siteSection,
  suppressPdfLink,
  reader,
  orthography = defaultOrthography,
}: PostProps<{ galleryShown: boolean; currentImgUrl: string | null }> & {
  reader?: KorporaReader;
  orthography?: Orthography;
}) {
  const content = useMemo(
    () => buildDOMFromJSONBasic(post.content, { setState }),
    [post.content, setState]
  );
  const renderedReader = useMemo(() => reader && renderKorporaReader(reader, orthography), [reader, orthography]);
  const isBookPath = post.slug[1] === "books";
  const isBookMainPage = isBookPath && post.slug.length === 3;
  const isKorporaTextPage =
    post.slug[1] === "texts" && post.slug.length === 3;
  const showBookStyleCover =
    isBookMainPage || (isKorporaTextPage && Boolean(post.coverImage));

  const header = (
    <PostHeader
      post={post}
      siteSection={siteSection}
      suppressPdfLink={suppressPdfLink}
      printHideTitle={isBookMainPage}
      compact={isKorporaTextPage && post["meta.type"] === "korpora"}
    />
  );

  return (
    <>
      <ArticleShell
        hasToc={!!hasToc}
        bookPrintRoot={isBookPath}
        bookMainPage={isBookMainPage}
      >
        {showBookStyleCover ? <BookPdfCover post={post} /> : null}
        <div className={isBookPath ? "book-print-content" : undefined}>
          {reader && renderedReader ? (
            <section
              className="korpora w-full"
              data-korpora-slug={reader.slug}
              data-korpora-cols={renderedReader.columns}
              aria-label="Parallel text"
            >
              <div className="korpora__sticky">
                {header}
                <ContentWrapperClasses isBookPath={false} />
                {post.content ? <div className="korpora__preamble">{content}</div> : null}
                <div
                  className="korpora__toolbar"
                  role="group"
                  aria-label="Translation columns"
                  dangerouslySetInnerHTML={{ __html: renderedReader.toolbarHtml }}
                />
              </div>
              <div className="korpora__scroll" dangerouslySetInnerHTML={{ __html: renderedReader.tableHtml }} />
            </section>
          ) : (
            <>
              {header}
              <ContentWrapperClasses isBookPath={isBookPath} />
              {content}
            </>
          )}
          {post["meta.type"] === "korpora" ? (
            <KorporaTableClient
              key={`${post.slug.join("/")}/${orthography}`}
              reader={reader}
              orthography={orthography}
              storageSlug={post.slug.slice(1).join("/")}
            />
          ) : null}
          {posts && posts.length > 0 ? (
            <AllStories posts={posts} lang={lang} />
          ) : null}
        </div>
      </ArticleShell>
    </>
  );
}

export default PostBody;
