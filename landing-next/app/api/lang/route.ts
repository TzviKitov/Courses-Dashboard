import { NextResponse, type NextRequest } from "next/server";
import { LANG_COOKIE, LANG_COOKIE_MAX_AGE, parseLang, stripArPrefix, toArPath, type Lang } from "@/lib/i18n/lang";

/**
 * Where to send the visitor after switching: the page they came from (same site only),
 * so the switch works as a plain form post, with or without JavaScript.
 */
function backTarget(request: NextRequest, lang: Lang): URL {
  const fallback = request.nextUrl.clone();
  fallback.pathname = lang === "ar" ? toArPath("/") : "/";
  fallback.search = "";
  const referer = request.headers.get("referer");
  if (!referer) return fallback;
  try {
    const from = new URL(referer);
    if (from.origin !== request.nextUrl.origin) return fallback;
    // set pieces on our own URL (never build one from the path), so "//host" cannot leave the site
    const target = request.nextUrl.clone();
    // Arabic lives under /ar; Hebrew is the plain address
    target.pathname = lang === "ar" ? toArPath(from.pathname) : stripArPrefix(from.pathname);
    target.search = from.search;
    return target;
  } catch {
    return fallback;
  }
}

/** Sets the `av-lang` cookie ("he" or "ar") and returns to the page that asked. */
export async function POST(request: NextRequest) {
  let wanted: unknown;
  try {
    wanted = (await request.formData()).get("lang");
  } catch {
    wanted = undefined;
  }

  const lang = parseLang(wanted);
  const response = NextResponse.redirect(backTarget(request, lang), 303);
  response.cookies.set(LANG_COOKIE, lang, {
    path: "/",
    maxAge: LANG_COOKIE_MAX_AGE,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  return response;
}
