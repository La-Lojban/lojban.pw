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
  CheckIcon,
  GlobeAltIcon,
  ListBulletIcon,
  XMarkIcon,
} from "@heroicons/react/24/solid";
import { useRouter } from "next/router";

import { header } from "../config/config";
import { orthographies, type Orthography } from "../lib/korpora/orthography";
import type { OrthographyPreference } from "../lib/korpora/useOrthography";
import {
  currentPageContentsLabel,
  isSiteLanguage,
  langDict,
} from "../lib/lang-native";
import { Items } from "../lib/api";
import { closeXicon } from "../lib/buttons";
import { getClosestHeaderId } from "../lib/toc";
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
  navLinkWrap: "mt-auto hidden min-w-0 hover:no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-white",
  navBtn:
    "h-8 text-gray-100 text-base leading-none px-4 rounded shadow-md items-center relative overflow-hidden active:transform active:translate-y-px transition-all duration-150 hover:shadow-lg hover:scale-105 hover:-translate-y-0.5",
  navBtnIconWrap:
    "absolute flex items-center justify-center text-xl opacity-80 left-1 top-1 bottom-1",
  navBtnLabel: "truncate py-1 relative z-10 pl-4",
  rightCluster: "flex shrink-0 items-center gap-1 overflow-visible",
  iconButton:
    "flex size-11 select-none items-center justify-center rounded-md text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white",
  buttonIcon: "size-6",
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
  "sm:flex",
  "sm:flex",
  "md:flex",
  "min-[850px]:flex",
  "lg:flex",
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
function LogoLink({ href }: { href: string }) {
  return (
    <div className={tw.logoWrap}>
      <Link href={href} prefetch={false} className={tw.logoLink}>
        <img
          className={tw.logoImg}
          src="/assets/pixra/ralju/ralju_lanci.svg"
          alt="Lojban logo"
        />
      </Link>
    </div>
  );
}

export type LanguageOption = { language: string; fullPath: string };

function LanguageSelectDesktop({
  currentLanguage,
  options,
  getColor,
  onChange,
}: {
  currentLanguage: string;
  options: LanguageOption[];
  getColor: (c: string) => string;
  onChange: (e: ChangeEvent<HTMLSelectElement>) => void;
}) {
  const current = options.find((option) => option.language === currentLanguage);

  return (
    <select
      aria-label="Change language"
      className={`${tw.langSelectDesktop} ${getColor("bg-deep-orange-300")} ${getColor("hover:bg-deep-orange-200")}`}
      onChange={onChange}
      value={current?.fullPath ?? ""}
    >
      {!current && <option value="" disabled hidden>Choose language</option>}
      {options.map(({ language, fullPath }) => (
        <option key={language} value={fullPath} lang={language}>
          {langDict[language] ?? language}
        </option>
      ))}
    </select>
  );
}

function LanguageSelectMobile({
  currentLanguage,
  options,
}: {
  currentLanguage: string;
  options: LanguageOption[];
}) {
  return (
    <Menu as="div" className="relative sm:hidden">
      <MenuButton aria-label="Change language" className={tw.iconButton}>
        <GlobeAltIcon className={tw.buttonIcon} aria-hidden="true" />
      </MenuButton>
      <MenuItems
        modal={false}
        className="absolute right-0 top-full z-10 mt-1 max-h-[60dvh] w-44 overflow-y-auto overscroll-contain rounded-md bg-white p-1 text-gray-900 shadow-lg ring-1 ring-black/10 focus:outline-none"
      >
        {options.map(({ language, fullPath }) => (
          <MenuItem key={language}>
            <Link
              href={`/${fullPath.replace(/^\/+/, "")}`}
              prefetch={false}
              lang={language}
              aria-current={language === currentLanguage ? "true" : undefined}
              className="flex min-h-11 items-center justify-between gap-2 rounded px-3 text-gray-900 hover:text-gray-900 data-[focus]:bg-brown-100 aria-[current]:font-semibold hover:no-underline"
            >
              {langDict[language] ?? language}
              {language === currentLanguage ? (
                <CheckIcon className="size-4 shrink-0" aria-hidden="true" />
              ) : null}
            </Link>
          </MenuItem>
        ))}
      </MenuItems>
    </Menu>
  );
}

function OrthographyMenu({ value, onChange }: OrthographyPreference) {
  return (
    <Menu as="div" className="relative">
      <MenuButton
        aria-label="Lojban orthography"
        title={orthographies[value]}
        className={tw.iconButton}
      >
        <img
          src="/assets/icons/drakono-c.svg"
          width={24}
          height={24}
          alt=""
          aria-hidden="true"
        />
      </MenuButton>
      <MenuItems
        modal={false}
        className="absolute left-0 top-full z-10 mt-1 w-44 rounded-md bg-white p-1 text-gray-900 shadow-lg ring-1 ring-black/10 focus:outline-none sm:left-auto sm:right-0"
      >
        {(Object.keys(orthographies) as Orthography[]).map((option) => (
          <MenuItem key={option}>
            <button
              type="button"
              onClick={() => onChange(option)}
              aria-current={option === value ? "true" : undefined}
              className="flex min-h-11 w-full items-center justify-between gap-2 rounded px-3 text-left data-[focus]:bg-brown-100 aria-[current]:font-semibold"
            >
              {orthographies[option]}
              {option === value ? <CheckIcon className="size-4" aria-hidden="true" /> : null}
            </button>
          </MenuItem>
        ))}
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
  const href = item.foundTitle ? (item.foundTitle.url as string) : `/en${item.url}`;
  const label = item.foundTitle ? (item.foundTitle.name as string) : item.name;
  const rawIcon = item.foundTitle?.icon;
  const icon =
    rawIcon != null && String(rawIcon).trim() !== ""
      ? String(rawIcon).trim()
      : undefined;

  return (
    <Link
      href={href}
      prefetch={false}
      className={`${tw.navLinkWrap} ${tw.navBtn} ${displayClass} ${getColor("bg-deep-orange-300")} ${getColor("hover:bg-deep-orange-200")}`}
    >
      {icon ? <span className={tw.navBtnIconWrap} aria-hidden="true">{icon}</span> : null}
      <span className={tw.navBtnLabel}>{label}</span>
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
  const href = item.foundTitle ? (item.foundTitle.url as string) : `/en${item.url}`;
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
              prefetch={false}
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

function BurgerButton({ open }: { open: boolean }) {
  return (
    <Popover.Button
      type="button"
      onClick={() => {
        getClosestHeaderId();
      }}
      className={`${tw.iconButton} lg:hidden`}
    >
      <span className="sr-only">Open main menu</span>
      {open ? (
        <XMarkIcon id="xicon" className={tw.buttonIcon} aria-hidden="true" />
      ) : (
        <Bars3Icon className={tw.buttonIcon} aria-hidden="true" />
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
  languageOptions,
  orthography,
}: {
  toc?: TocElem[];
  tocList?: TocItem[];
  path?: string;
  allPosts?: Items[];
  currentLanguage?: string;
  posts?: Items[];
  languageOptions?: LanguageOption[];
  orthography?: OrthographyPreference;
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
        const url = `/${currentLanguage}${item.url}`;
        const post = allPosts.find(({ slug }) => `/${slug.join("/")}` === url);
        const foundTitle = post ? { ...post, url, name: post.title } : undefined;
        return { ...item, foundTitle };
      }),
    [allPosts, currentLanguage],
  );

  const handleLanguageChange = (event: ChangeEvent<HTMLSelectElement>) => {
    router.push(`/${event.target.value.replace(/^\/+/, "")}`);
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

  const homeSlug = `${currentLanguage}/welcome`;
  const homePath = allPosts.some(({ slug }) => slug.join("/") === homeSlug)
    ? `/${homeSlug}/`
    : "/en/welcome/";

  const options = languageOptions ?? [
    { language: currentLanguage, fullPath: path },
    ...posts.flatMap(({ language, fullPath }) =>
      typeof language === "string" && language !== currentLanguage &&
      isSiteLanguage(language) && typeof fullPath === "string" && fullPath
        ? [{ language, fullPath }]
        : []
    ),
  ];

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
                  <LogoLink href={homePath} />

                  <div className={tw.desktopNav}>
                    {options.length > 0 && (
                      <LanguageSelectDesktop
                        currentLanguage={currentLanguage}
                        options={options}
                        getColor={getColor}
                        onChange={handleLanguageChange}
                      />
                    )}

                    {header_.map((item, index) => (
                      <DesktopNavButton
                        displayClass={
                          desktopLinkVisibility[index] ?? "lg:flex"
                        }
                        key={item.url}
                        item={item}
                        getColor={getColor}
                      />
                    ))}
                  </div>
                </div>

                <div className={tw.rightCluster}>
                  {orthography ? <OrthographyMenu {...orthography} /> : null}
                  {options.length > 0 && (
                    <LanguageSelectMobile
                      currentLanguage={currentLanguage}
                      options={options}
                    />
                  )}

                  <SiteSearch
                    currentLanguage={currentLanguage}
                    buttonClassName={tw.iconButton}
                  />

                  <BurgerButton open={open} />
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
