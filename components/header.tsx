/**
 * SFC-style layout (dependency order: styles → markup → script):
 *   STYLES — Tailwind fragments
 *   MARKUP — presentational pieces
 *   SCRIPT — data + composition
 */
import {
  useState,
  useEffect,
  useMemo,
  useCallback,
  type ChangeEvent,
} from "react";
import Link from "next/link";
import {
  Menu,
  MenuButton,
  MenuItem,
  MenuItems,
  Popover,
} from "@headlessui/react";
import {
  Bars3Icon,
  GlobeAltIcon,
  ListBulletIcon,
  XMarkIcon,
} from "@heroicons/react/24/solid";
import { useRouter } from "next/router";

import { header } from "../config/config";
import {
  currentPageContentsLabel,
  isSiteLanguage,
  langDict,
} from "../lib/lang-native";
import { Items } from "../lib/api";
import { closeXicon } from "../lib/buttons";
import { getClosestHeaderId } from "../lib/toc";
import { TPost } from "../types/post";
import { TocElem, TocItem } from "../types/toc";
import { SiteSearch } from "./site-search";

// -----------------------------------------------------------------------------
// STYLES
// -----------------------------------------------------------------------------
const tw = {
  popoverNav: "z-50 overflow-visible shadow-md print:hidden",
  inner: "max-w-7xl mx-auto overflow-visible px-4 sm:px-6 lg:px-8",
  bar: "flex h-12 items-center justify-between overflow-visible",
  leftCluster: "flex min-w-0 items-center",
  logoWrap: "flex-shrink-0",
  logoLink: "hover:no-underline",
  logoImg:
    "logo active:transform active:translate-y-px transition-all duration-150 hover:scale-110 hover:brightness-110",
  desktopNav: "ml-5 hidden min-w-0 items-center gap-3 sm:flex",
  langSelectDesktop:
    "outline-none py-1 h-8 flex-shrink-0 text-gray-100 text-base leading-none pl-2 rounded shadow-md focus:outline-none flex items-center active:transform active:translate-y-px transition-all duration-150 hover:shadow-lg hover:scale-105 cursor-pointer",
  navLinkWrap: "mt-auto hidden min-w-0 hover:no-underline",
  navBtn:
    "h-8 flex-shrink-0 text-gray-100 text-base leading-none px-4 rounded shadow-md focus:outline-none flex w-full items-center relative overflow-hidden active:transform active:translate-y-px transition-all duration-150 hover:shadow-lg hover:scale-105 hover:-translate-y-0.5",
  navBtnIconWrap:
    "absolute flex items-center justify-center text-xl opacity-80 left-1 top-1 bottom-1",
  navBtnLabel: "truncate py-1 relative z-10 pl-4",
  rightCluster: "flex shrink-0 items-center overflow-visible",
  burgerBtn:
    "select-none inline-flex items-center justify-center p-2 rounded-md text-white lg:hidden focus:outline-none transition-all duration-150 hover:shadow-lg hover:scale-110",
  burgerIcon: "block h-6 w-6",
  panel: "bg-gray-100 shadow-lg",
  panelInner: "flex flex-col gap-0 py-2",
  burgerLinksRow: "mx-2 flex flex-wrap gap-1.5 sm:mx-3",
  burgerMenuLink:
    "inline-flex max-w-full min-w-0 items-center rounded-md border border-gray-400/50 bg-white px-2 py-1 text-xs font-medium text-black shadow-sm in-topbar-toc hover:no-underline sm:px-2.5 sm:py-1.5 sm:text-sm active:translate-y-px",
  tocHeading: "mt-2 flex flex-wrap items-center gap-2 bg-gray-200 min-w-0",
  tocNav:
    "toc mb-0 w-full bottom-0 md:top-20 h-48 md:h-screen font-medium text-sm overflow-ellipsis",
  tocScroll: "mb-0 h-full space-y-1 overflow-y-auto pb-0",
  tocLink: "block border-b",
  tocLinkBase:
    "text-black in-topbar-toc hover:no-underline px-3 py-2 text-sm font-medium overflow-ellipsis",
} as const;

const desktopLinkVisibility = [
  "sm:block",
  "sm:block",
  "md:block",
  "min-[850px]:block",
  "lg:block",
];
const menuLinkVisibility = [
  "sm:hidden",
  "sm:hidden",
  "md:hidden",
  "min-[850px]:hidden",
  "lg:hidden",
];

// -----------------------------------------------------------------------------
// MARKUP
// -----------------------------------------------------------------------------
function LogoLink({ currentLanguage }: { currentLanguage: string }) {
  return (
    <div className={tw.logoWrap}>
      <Link href={`/${currentLanguage}/welcome`} className={tw.logoLink}>
        <img
          className={tw.logoImg}
          src="/assets/pixra/ralju/ralju_lanci.svg"
          alt="Lojban logo"
        />
      </Link>
    </div>
  );
}

function LanguageSelectDesktop({
  path,
  currentLanguage,
  posts,
  defaultLangKey,
  getColor,
  onChange,
  langDict,
}: {
  path: string;
  currentLanguage: string;
  posts: Items[];
  defaultLangKey: string;
  getColor: (c: string) => string;
  onChange: (e: ChangeEvent<HTMLSelectElement>) => void;
  langDict: Record<string, string>;
}) {
  return (
    <select
      className={`${tw.langSelectDesktop} ${getColor("bg-deep-orange-300")} ${getColor("hover:bg-deep-orange-200")}`}
      onChange={onChange}
      defaultValue={langDict[defaultLangKey] ?? defaultLangKey}
    >
      <option key={`bangu-${currentLanguage}`} value={path}>
        {langDict[currentLanguage] ?? currentLanguage}
      </option>
      {posts
        .filter((p) => p.language !== currentLanguage)
        .map((p) => (
          <option key={`bangu-${p.language}`} value={p.fullPath as string}>
            {langDict[p.language as keyof typeof langDict] ?? p.language}
          </option>
        ))}
    </select>
  );
}

function LanguageSelectMobile({
  path,
  currentLanguage,
  posts,
}: {
  path: string;
  currentLanguage: string;
  posts: Items[];
}) {
  const options = [
    { language: currentLanguage, fullPath: path },
    ...posts.filter(
      (post) => post.language !== currentLanguage && post.fullPath,
    ),
  ];

  return (
    <Menu as="div" className="relative sm:hidden">
      <MenuButton
        aria-label="Change language"
        className="flex size-11 items-center justify-center rounded-md text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
      >
        <GlobeAltIcon className="size-6" aria-hidden="true" />
      </MenuButton>
      <MenuItems
        modal={false}
        className="absolute right-0 top-full z-10 mt-1 max-h-[60dvh] w-44 overflow-y-auto overscroll-contain rounded-md bg-white p-1 text-gray-900 shadow-lg ring-1 ring-black/10 focus:outline-none"
      >
        {options.map(({ language, fullPath }) => {
          const lang = String(language);
          return (
            <MenuItem key={lang}>
              <Link
                href={`/${String(fullPath ?? "").replace(/^\/+/, "")}`}
                prefetch={false}
                lang={lang}
                aria-current={lang === currentLanguage ? "true" : undefined}
                className="flex min-h-11 items-center rounded px-3 text-gray-900 hover:text-gray-900 data-[focus]:bg-brown-100 aria-[current]:font-semibold hover:no-underline"
              >
                {langDict[lang] ?? lang}
              </Link>
            </MenuItem>
          );
        })}
      </MenuItems>
    </Menu>
  );
}

type EnrichedHeaderItem = (typeof header)[number] & {
  foundTitle?: Items;
};

function DesktopNavButton({
  item,
  displayClass,
  getColor,
}: {
  item: EnrichedHeaderItem;
  displayClass: string;
  getColor: (c: string) => string;
}) {
  const href = item.foundTitle ? (item.foundTitle.url as string) : item.url;
  const label = item.foundTitle ? (item.foundTitle.name as string) : item.name;
  const rawIcon = item.foundTitle?.icon;
  const icon =
    rawIcon != null && String(rawIcon).trim() !== ""
      ? String(rawIcon).trim()
      : undefined;

  return (
    <Link href={href} className={`${tw.navLinkWrap} ${displayClass}`}>
      <button
        type="button"
        className={`${tw.navBtn} ${getColor("bg-deep-orange-300")} ${getColor("hover:bg-deep-orange-200")}`}
      >
        {icon ? <div className={tw.navBtnIconWrap}>{icon}</div> : null}
        <span className={tw.navBtnLabel}>{label}</span>
      </button>
    </Link>
  );
}

function BurgerMenuLink({
  item,
  displayClass,
  getColor,
  onNavigate,
}: {
  item: EnrichedHeaderItem;
  displayClass: string;
  getColor: (c: string) => string;
  onNavigate: () => void;
}) {
  const href = item.foundTitle ? (item.foundTitle.url as string) : item.url;
  const label = item.foundTitle ? (item.foundTitle.name as string) : item.name;

  return (
    <Link
      href={href}
      onClick={() => {
        closeXicon();
        onNavigate();
      }}
      className={`${tw.burgerMenuLink} ${displayClass} ${getColor("hover:text-deep-orange-600")} ${getColor("hover:border-deep-orange-400")}`}
    >
      <span className="truncate">{label}</span>
    </Link>
  );
}

function TopbarTocSection({
  listToC,
  getColor,
  onNavigate,
  currentLanguage,
}: {
  listToC: TocItem[];
  getColor: (c: string) => string;
  onNavigate: () => void;
  currentLanguage: string;
}) {
  const tocHeadingLabel = currentPageContentsLabel(currentLanguage);
  return (
    <div className="mt-0 flex min-w-0 flex-col">
      <h1 className={`${tw.tocHeading} ${tw.tocLinkBase}`}>
        <ListBulletIcon className="h-6 w-6 flex-shrink-0" aria-hidden />
        <span className="min-w-0 flex-1 italic leading-snug text-gray-600">
          {tocHeadingLabel}
        </span>
      </h1>

      <nav className={tw.tocNav}>
        <div id="toc-topbar" className={tw.tocScroll}>
          {listToC.map((item) => (
            <Link
              href={item.url}
              key={item.url}
              onClick={() => {
                closeXicon();
                onNavigate();
              }}
              className={`${tw.tocLink} ${getColor("hover:text-deep-orange-600")} ${tw.tocLinkBase} lme-ml-${(item.depth - 2) * 2}`}
            >
              {item.name}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}

function BurgerButton({
  open,
  getColor,
}: {
  open: boolean;
  getColor: (c: string) => string;
}) {
  return (
    <Popover.Button
      type="button"
      onClick={() => {
        getClosestHeaderId();
      }}
      className={`${tw.burgerBtn} ${getColor("bg-deep-orange-400")} ${getColor("hover:bg-deep-orange-300")}`}
    >
      <span className="sr-only">Open main menu</span>
      {open ? (
        <XMarkIcon id="xicon" className={tw.burgerIcon} aria-hidden="true" />
      ) : (
        <Bars3Icon className={tw.burgerIcon} aria-hidden="true" />
      )}
    </Popover.Button>
  );
}

// -----------------------------------------------------------------------------
// SCRIPT
// -----------------------------------------------------------------------------
export default function TopBar({
  toc = [],
  tocList,
  path = "",
  allPosts = [],
  currentLanguage = "en",
  posts = [],
  post,
}: {
  toc?: TocElem[];
  tocList?: TocItem[];
  path?: string;
  allPosts?: Items[];
  currentLanguage?: string;
  posts?: Items[];
  post?: TPost;
}) {
  const router = useRouter();
  const [useDeepOrange, setUseDeepOrange] = useState<boolean | undefined>(
    undefined,
  );

  const listToC: TocItem[] = useMemo(
    () =>
      tocList ??
      toc.map((tocElem) => ({
        depth: parseInt(tocElem.depth, 10),
        name: tocElem.value,
        url: `${path}#${tocElem.id}`,
      })),
    [tocList, toc, path],
  );

  const hasToC = listToC.length > 0;

  const header_: EnrichedHeaderItem[] = useMemo(
    () =>
      header.map((item) => {
        const foundTitle = allPosts
          .reduce((acc, p) => {
            const slug = "/" + p.slug.join("/");
            const localizedUrl = `/${currentLanguage}` + item.url;
            if ([item.url, localizedUrl].includes(slug)) {
              acc.push({
                slug: p.slug,
                url: localizedUrl,
                icon: p.icon ?? "",
                name: p.title,
                directory: p.slug[0],
                coverImage: p.coverImage,
              });
            }
            return acc;
          }, [] as Items[])
          .sort((a, b) => (a.directory === currentLanguage ? -1 : 0))[0];
        return { ...item, foundTitle };
      }),
    [allPosts, currentLanguage],
  );

  const handleLanguageChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const language = event.target.value;
    router.push(`/${language}`);
  };

  useEffect(() => {
    const colorPreference = localStorage.getItem("headerColor");
    setUseDeepOrange(colorPreference === "brown" ? false : true);

    const timer = setTimeout(() => {
      setUseDeepOrange(false);
      localStorage.setItem("headerColor", "brown");
    }, 30000);
    return () => clearTimeout(timer);
  }, []);

  const getColor = useCallback(
    (className: string) => {
      return [undefined, false].includes(useDeepOrange)
        ? className.replace(/deep-orange/g, "brown")
        : className;
    },
    [useDeepOrange],
  );

  const defaultLangKey = post?.slug[0] ?? router.asPath.split("/")[1] ?? "en";

  /** Omit book-only URL locales (`siteLocale: false` in `config/locales.json`) from alternates. */
  const languageSelectPosts = useMemo(() => {
    if (!posts.length) return posts;
    return posts.filter(
      (p) =>
        p.language === currentLanguage || isSiteLanguage(String(p.language)),
    );
  }, [posts, currentLanguage]);

  return (
    <>
      <Popover
        as="nav"
        aria-label="Primary"
        className={`${tw.popoverNav} ${getColor("bg-deep-orange-400")}`}
      >
        {({ open }) => (
          <>
            <div className={tw.inner}>
              <div className={tw.bar}>
                <div className={tw.leftCluster}>
                  <LogoLink currentLanguage={currentLanguage} />

                  <div className={tw.desktopNav}>
                    <LanguageSelectDesktop
                      path={path}
                      currentLanguage={currentLanguage}
                      posts={languageSelectPosts}
                      defaultLangKey={defaultLangKey}
                      getColor={getColor}
                      onChange={handleLanguageChange}
                      langDict={langDict}
                    />

                    {header_.map((item, index) => (
                      <DesktopNavButton
                        displayClass={
                          desktopLinkVisibility[index] ?? "lg:block"
                        }
                        key={item.url}
                        item={item}
                        getColor={getColor}
                      />
                    ))}
                  </div>
                </div>

                <div className={tw.rightCluster}>
                  <LanguageSelectMobile
                    path={path}
                    currentLanguage={currentLanguage}
                    posts={languageSelectPosts}
                  />

                  <SiteSearch
                    currentLanguage={currentLanguage}
                    getColor={getColor}
                  />

                  <BurgerButton open={open} getColor={getColor} />
                </div>
              </div>
            </div>

            <Popover.Panel className={`${tw.panel} lg:hidden`}>
              {({ close }) => (
                <div className={tw.panelInner}>
                  {header_.length > 0 ? (
                    <div className={tw.burgerLinksRow}>
                      {header_.map((item, index) => (
                        <BurgerMenuLink
                          displayClass={
                            menuLinkVisibility[index] ?? "lg:hidden"
                          }
                          key={item.url}
                          item={item}
                          getColor={getColor}
                          onNavigate={close}
                        />
                      ))}
                    </div>
                  ) : null}

                  {hasToC ? (
                    <TopbarTocSection
                      listToC={listToC}
                      getColor={getColor}
                      onNavigate={close}
                      currentLanguage={currentLanguage}
                    />
                  ) : null}
                </div>
              )}
            </Popover.Panel>
          </>
        )}
      </Popover>
    </>
  );
}
