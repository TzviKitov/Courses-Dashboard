import { cookies, headers } from "next/headers";
import { LANG_COOKIE, isTranslatedPath, parseLang, type Lang } from "./lang";

/** The visitor's language from the `av-lang` cookie (server components and route handlers). */
export async function getLang(): Promise<Lang> {
  const store = await cookies();
  return parseLang(store.get(LANG_COOKIE)?.value);
}

/** For the root layout: Hebrew on pages that are not translated (the proxy sets x-pathname). */
export async function getPageLang(): Promise<Lang> {
  const pathname = (await headers()).get("x-pathname");
  if (pathname && !isTranslatedPath(pathname)) return "he";
  return getLang();
}
