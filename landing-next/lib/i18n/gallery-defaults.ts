import type { Lang } from "./lang";

/** Added to a gallery URL to say "show everything": it turns the Arabic default off. */
export const SHOW_ALL_PARAM = "all";
export const SHOW_ALL_HREF = `/dashboard?${SHOW_ALL_PARAM}=1`;

/** What the Arabic gallery shows when the visitor has not chosen any filter yet. */
export const ARABIC_DEFAULT_PARAMS = {
  sector: "east_jerusalem",
  availability: "open",
} as const;

type ParamsLike = URLSearchParams | Record<string, string | string[] | undefined>;

function hasAnyParam(params: ParamsLike): boolean {
  if (params instanceof URLSearchParams) return Array.from(params.keys()).length > 0;
  return Object.keys(params).length > 0;
}

/** The Arabic default applies only in Arabic, and only when the URL has no query parameters at all. */
export function shouldApplyArabicDefaults(lang: Lang, params: ParamsLike): boolean {
  return lang === "ar" && !hasAnyParam(params);
}

/** The params the gallery should read: the Arabic defaults, or the URL's own params. */
export function galleryParamsForLang(
  lang: Lang,
  params: Record<string, string | string[] | undefined>
): Record<string, string | string[] | undefined> {
  return shouldApplyArabicDefaults(lang, params) ? { ...ARABIC_DEFAULT_PARAMS } : params;
}

/**
 * In Arabic an empty query would bring the default back, so a link or navigation that
 * means "no filters" carries `all=1`. Hebrew is left exactly as it was.
 */
export function keepEmptyQueryExplicit(lang: Lang, href: string): string {
  if (lang !== "ar") return href;
  const [path, query = ""] = href.split("?");
  if (query) return href;
  return `${path}?${SHOW_ALL_PARAM}=1`;
}
