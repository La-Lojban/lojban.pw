/**
 * SFC-style layout (dependency order: styles → markup → script):
 *   STYLES — Tailwind fragments
 *   MARKUP — presentational pieces
 *   SCRIPT — data + composition
 */
import Avatar from "./avatar";
import { PdfDocumentIcon } from "./pdf-document-icon";
import DateFormatter from "./date-formatter";
import PostTitle from "./post-title";
import { TPost } from "../types/post";

// -----------------------------------------------------------------------------
// STYLES
// -----------------------------------------------------------------------------
const tw = {
  headerRow: "flex items-center",
  pdfLink:
    "mr-2 hover:from-lime-200 hover:to-lime-200 ease bg-gradient-to-br from-lime-50 to-white-900 h-10 inline-flex items-center py-1 px-3 border border-lime-500 hover:border-lime-600 rounded-l-md shadow-md print:hidden",
  pdfIcon: "w-6 h-8",
  avatarDesktop: "hidden md:block md:mb-12",
  metaBlock: "mx-auto",
  avatarMobile: "block md:hidden mb-6",
  dateWrap: "mb-6 text-lg",
} as const;

// -----------------------------------------------------------------------------
// MARKUP
// -----------------------------------------------------------------------------
function PdfDownloadLink({
  href,
}: {
  href: string;
}) {
  return (
    <a
      key="bangu-pdf"
      href={href}
      className={tw.pdfLink}
    >
      <PdfDocumentIcon className={tw.pdfIcon} />
    </a>
  );
}

function PostHeaderTopRow({
  showPdf,
  pdfHref,
  title,
  printHideTitle,
}: {
  showPdf: boolean;
  pdfHref: string;
  title?: string;
  printHideTitle?: boolean;
}) {
  return (
    <div className={tw.headerRow}>
      {showPdf ? <PdfDownloadLink href={pdfHref} /> : null}
      {title ? (
        <div className={printHideTitle ? "print:hidden" : undefined}>
          <PostTitle>{title}</PostTitle>
        </div>
      ) : null}
    </div>
  );
}

// -----------------------------------------------------------------------------
// SCRIPT
// -----------------------------------------------------------------------------
type Props = {
  post: TPost;
  siteSection?: string;
  /** Hide header PDF when it appears in book chapter navigation. */
  suppressPdfLink?: boolean;
  /** Hide the title row in print (e.g. book index: title already on cover). */
  printHideTitle?: boolean;
  compact?: boolean;
};

function PostHeader({ post, siteSection, suppressPdfLink, printHideTitle, compact }: Props) {
  const { author, title, date } = post;
  const hasPdf = post && post.slug[1] === siteSection;
  const pdfHref = `/vreji/uencu/${post.slug[0]}/${post.slug[2]}.pdf`;

  if (compact) {
    return (
      <header className="korpora__heading mb-2 md:flex md:flex-wrap md:items-baseline md:gap-x-3">
        <h1 className="!my-0 text-3xl font-semibold leading-tight tracking-tight text-brown-900 md:text-4xl">
          {title}
        </h1>
        {author?.name ? <p className="!my-1 text-sm text-brown-700">{author.name}</p> : null}
      </header>
    );
  }
  return (
    <>
      <PostHeaderTopRow
        showPdf={!!hasPdf && !suppressPdfLink}
        pdfHref={pdfHref}
        title={title}
        printHideTitle={printHideTitle}
      />
      {author?.name ? (
        <div className={tw.avatarDesktop}>
          <Avatar
            name={author.name}
            picture={author.picture ?? ""}
          />
        </div>
      ) : null}
      {author || date ? (
        <div className={tw.metaBlock}>
          {author?.name ? (
            <div className={tw.avatarMobile}>
              <Avatar
                name={author.name}
                picture={author.picture ?? ""}
              />
            </div>
          ) : null}
          {date ? (
            <div className={tw.dateWrap}>
              <DateFormatter dateString={date} />
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

export default PostHeader;
