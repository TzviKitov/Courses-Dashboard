import { cookies, headers } from "next/headers";
import { LANG_COOKIE, LANG_HEADER, isTranslatedPath, parseLang, type Lang } from "./lang";

/** The visitor's language from the `av-lang` cookie (server components and route handlers). */
export async function getLang(): Promise<Lang> {
  // a request that came in through /ar is Arabic even before the cookie exists
  const forced = (await headers()).get(LANG_HEADER);
  if (forced === "ar" || forced === "he") return forced;
  const store = await cookies();
  return parseLang(store.get(LANG_COOKIE)?.value);
}

/** For the root layout: Hebrew on pages that are not translated (the proxy sets x-pathname). */
export async function getPageLang(): Promise<Lang> {
  const pathname = (await headers()).get("x-pathname");
  if (pathname && !isTranslatedPath(pathname)) return "he";
  return getLang();
}
