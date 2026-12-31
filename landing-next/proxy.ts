import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import {
  canCreateCourses,
  isAdmin,
  isPendingInstructor,
} from "@/lib/auth/admin";
import { getPageAuthRequirement, signInRedirectUrl } from "@/lib/auth/guards";
import {
  IDLE_COOKIE,
  IDLE_COOKIE_MAX_AGE_SEC,
  INSTRUCTOR_IDLE_MS,
  idleCookieOptions,
  isDisabledUser,
} from "@/lib/auth/session-policy";
import { getUserRole } from "@/lib/auth/types";
import { buildCsp, newNonce } from "@/lib/security/csp";
import { LANG_COOKIE, LANG_COOKIE_MAX_AGE, LANG_HEADER, isArPath, isFreshEntry, stripArPrefix } from "@/lib/i18n/lang";

function redirectPreservingCookies(
  url: URL,
  from: NextResponse,
  extra?: (res: NextResponse) => void
): NextResponse {
  const to = NextResponse.redirect(url);
  const pathHeader = from.headers.get("x-pathname");
  if (pathHeader) to.headers.set("x-pathname", pathHeader);
  for (const cookie of from.cookies.getAll()) {
    to.cookies.set(cookie);
  }
  extra?.(to);
  return to;
}

/**
 * Refreshes the Supabase auth cookie on each request so server components
 * always see an up-to-date session. Enforces page-level auth when DB mode is on.
 *
 * Note: file is named `proxy.ts` (Next.js 16+) - previously known as
 * `middleware.ts`. See https://nextjs.org/docs/messages/middleware-to-proxy.
 *
 * Every response leaves with an enforced CSP carrying a per-request nonce. The policy also goes on
 * the request, so Next stamps its own scripts, and `x-nonce` lets the root layout stamp ours.
 */
export async function proxy(request: NextRequest) {
  const nonce = newNonce();
  const csp = buildCsp(nonce, {
    dev: process.env.NODE_ENV !== "production",
    // Sign-out is a form post that redirects to the canonical address, which can differ from the one
    // being visited; browsers apply form-action to that redirect as well.
    siteUrl: process.env.NEXT_PUBLIC_BASE_URL,
  });
  // Request headers for the page renderer, on every path that renders a page.
  const forward = () => {
    const headers = new Headers(request.headers);
    headers.set("x-nonce", nonce);
    headers.set("Content-Security-Policy", csp);
    return headers;
  };
  const response = await route(request, forward);
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

async function route(request: NextRequest, forward: () => Headers): Promise<NextResponse> {
  // /ar and /ar/l/<id>: the public site in Arabic on a short address. Rewritten to the normal page,
  // with the language passed along, and remembered in the cookie so links inside stay Arabic.
  if (isArPath(request.nextUrl.pathname)) {
    const target = request.nextUrl.clone();
    target.pathname = stripArPrefix(request.nextUrl.pathname);
    const forwarded = forward();
    forwarded.set(LANG_HEADER, "ar");
    forwarded.set("x-pathname", target.pathname);
    const rewritten = NextResponse.rewrite(target, { request: { headers: forwarded } });
    rewritten.headers.set("x-pathname", target.pathname);
    rewritten.cookies.set(LANG_COOKIE, "ar", {
      path: "/",
      maxAge: LANG_COOKIE_MAX_AGE,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
    return rewritten;
  }

  // The bare address opens in Hebrew when someone arrives from outside (typed, bookmark, a shared link),
  // even if an earlier visit left the Arabic cookie. Language is kept when moving inside the site.
  if (
    isFreshEntry(request.nextUrl.pathname, request.headers.get("sec-fetch-site")) &&
    request.cookies.get(LANG_COOKIE)?.value === "ar"
  ) {
    const forwarded = forward();
    forwarded.set(LANG_HEADER, "he");
    forwarded.set("x-pathname", request.nextUrl.pathname);
    const res = NextResponse.next({ request: { headers: forwarded } });
    res.headers.set("x-pathname", request.nextUrl.pathname);
    res.cookies.set(LANG_COOKIE, "he", {
      path: "/",
      maxAge: LANG_COOKIE_MAX_AGE,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
    return res;
  }

  const { pathname, search } = request.nextUrl;
  const returnPath = `${pathname}${search}`;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const authRequired = getPageAuthRequirement(pathname);

  if (!url || !anonKey) {
    if (
      authRequired === "authenticated" ||
      authRequired === "admin" ||
      authRequired === "instructor"
    ) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    const response = NextResponse.next({ request: { headers: forward() } });
    response.headers.set("x-pathname", pathname);
    return response;
  }

  let response = NextResponse.next({ request: { headers: forward() } });
  response.headers.set("x-pathname", pathname);

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet) => {
        response = NextResponse.next({ request: { headers: forward() } });
        response.headers.set("x-pathname", pathname);
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user && isDisabledUser(user)) {
    await supabase.auth.signOut();
    const signIn = new URL(signInRedirectUrl(returnPath), request.url);
    signIn.searchParams.set("disabled", "1");
    return redirectPreservingCookies(signIn, response);
  }

  if (
    (authRequired === "authenticated" ||
      authRequired === "admin" ||
      authRequired === "instructor") &&
    !user
  ) {
    const signIn = new URL(signInRedirectUrl(returnPath), request.url);
    return NextResponse.redirect(signIn);
  }

  if (authRequired === "admin" && user && !isAdmin(user)) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  if (authRequired === "instructor" && user) {
    if (isPendingInstructor(user)) {
      return NextResponse.redirect(new URL("/auth/pending", request.url));
    }
    if (!canCreateCourses(user)) {
      // Signed in but not a guide yet (for example "Google" before registering): offer to ask for approval.
      return NextResponse.redirect(new URL("/auth/pending", request.url));
    }
  }

  const role = getUserRole(user);
  const isStaff = Boolean(user) && (role === "admin" || role === "instructor");

  if (isStaff && user && (authRequired === "admin" || authRequired === "instructor")) {
    const lastRaw = request.cookies.get(IDLE_COOKIE)?.value;
    const seen = lastRaw ? Number(lastRaw) : 0;
    const now = Date.now();
    // A fresh sign-in counts as activity, so an old cookie cannot throw out someone who just came in.
    const signedIn = Date.parse(user.last_sign_in_at ?? "") || 0;
    const last = seen ? Math.max(seen, signedIn) : 0;
    if (last && Number.isFinite(last) && now - last > INSTRUCTOR_IDLE_MS) {
      // This device only: the phone or the other computer stays signed in.
      await supabase.auth.signOut({ scope: "local" });
      const signIn = new URL(signInRedirectUrl(returnPath), request.url);
      signIn.searchParams.set("idle", "1");
      return redirectPreservingCookies(signIn, response, (res) => {
        res.cookies.set(IDLE_COOKIE, "", idleCookieOptions(0));
      });
    }
    response.cookies.set(IDLE_COOKIE, String(now), idleCookieOptions(IDLE_COOKIE_MAX_AGE_SEC));
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|media/|sb/|gstatic/|gfonts/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
