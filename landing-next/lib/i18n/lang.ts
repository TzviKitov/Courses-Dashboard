/** Interface language of the public site. Hebrew is the default; Arabic is opt-in. */
export type Lang = "he" | "ar";

export const LANG_COOKIE = "av-lang";
export const DEFAULT_LANG: Lang = "he";
export const LANG_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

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

/** The language the switch button offers. */
export function otherLang(lang: Lang): Lang {
  return lang === "ar" ? "he" : "ar";
}
