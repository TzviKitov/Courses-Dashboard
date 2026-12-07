/** Interface language of the public site. Hebrew is the default; Arabic is opt-in. */
export type Lang = "he" | "ar";

export const LANG_COOKIE = "av-lang";
export const DEFAULT_LANG: Lang = "he";
export const LANG_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** Set by the proxy on a request that came in through /ar, so the very first page is already Arabic. */
export const LANG_HEADER = "x-av-lang";

/** The Arabic entry address: /ar opens the public site in Arabic (and keeps Arabic, via the cookie). */
export const AR_PREFIX = "/ar";

/** "/ar" -> "/", "/ar/l/abc" -> "/l/abc"; any other path is returned unchanged. */
export function stripArPrefix(pathname: string): string {
  if (pathname === AR_PREFIX) return "/";
  if (pathname.startsWith(AR_PREFIX + "/")) return pathname.slice(AR_PREFIX.length);
  return pathname;
}

export function isArPath(pathname: string): boolean {
  return pathname === AR_PREFIX || pathname.startsWith(AR_PREFIX + "/");
}

/** The address of a public page under /ar: "/" and "/dashboard" become "/ar"; "/l/abc" becomes "/ar/l/abc". */
export function toArPath(pathname: string): string {
  if (isArPath(pathname)) return pathname;
  if (pathname === "/" || pathname === "/dashboard") return AR_PREFIX;
  if (pathname.startsWith("/l/")) return AR_PREFIX + pathname;
  return pathname;
}

/** Anything that is not exactly "ar" or "he" (missing, odd, wrong case) means Hebrew. */
export function parseLang(value: unknown): Lang {
  return value === "ar" ? "ar" : DEFAULT_LANG;
}

/**
 * The language of a request: ONLY the `av-lang` cookie counts. Accept-Language, the device
 * language, IP or location are never used, so the site opens in Hebrew until the visitor
 * presses the language button.
 */
export function langFromRequest(request: Request): Lang {
  const forced = request.headers.get(LANG_HEADER);
  if (forced === "ar" || forced === "he") return forced;
  const cookie = request.headers.get("cookie") ?? "";
  for (const part of cookie.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === LANG_COOKIE) return parseLang(rest.join("="));
  }
  return DEFAULT_LANG;
}

/** Only these public pages are translated; every other page (admin, create, privacy, ...) stays Hebrew. */
export function isTranslatedPath(pathname: string): boolean {
  return pathname === "/" || pathname === "/dashboard" || pathname.startsWith("/l/");
}

/**
 * Opening the bare address (typed, bookmarked, or from WhatsApp/another site) always starts in
 * Hebrew, even if an earlier visit left the Arabic cookie. Moving around inside the site keeps the
 * visitor's language. The browser says how the page was reached in Sec-Fetch-Site: "none" (typed or
 * bookmarked) or "cross-site" (a link from elsewhere); a missing header changes nothing.
 */
export function isFreshEntry(pathname: string, secFetchSite: string | null): boolean {
  if (pathname !== "/" && pathname !== "/dashboard") return false;
  return secFetchSite === "none" || secFetchSite === "cross-site";
}

/** The language the switch button offers. */
export function otherLang(lang: Lang): Lang {
  return lang === "ar" ? "he" : "ar";
}
