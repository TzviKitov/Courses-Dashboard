import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { readVerifierCookie, sealVerifier, verifierCookieName } from "@/lib/auth/pkce-state";
import {
  buildGoogleAuthUrl,
  GOOGLE_CALLBACK_PATH,
  GOOGLE_STATE_COOKIE,
  googleClientId,
  googleDirectEnabled,
  hashNonce,
  randomToken,
  sealGoogleState,
} from "@/lib/auth/google-direct";
import { sanitizeRedirectPath } from "@/lib/auth/guards";
import { signIntent } from "@/lib/auth/signed-intent";
import { getAuthOrigin, getSupabaseServer } from "@/lib/supabase/ssr";

type Provider = "google";
type Intent = "login" | "instructor" | "student" | "link";

/**
 * Starts OAuth (Google only; Microsoft sign-in was removed).
 * Query: provider, intent, redirect, landingId (optional for student)
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const provider = (url.searchParams.get("provider") || "google") as Provider;
  const intent = (url.searchParams.get("intent") || "login") as Intent;
  const redirectTo = sanitizeRedirectPath(
    url.searchParams.get("redirect") || "/dashboard"
  );
  const landingId = url.searchParams.get("landingId") || "";
  const invite = url.searchParams.get("invite") || "";
  const origin = getAuthOrigin(req);

  // The sign-in cookie (PKCE) is set on the host that starts the flow, and Google brings the
  // person back to the site's main address. Start on that same address, or the cookie is lost
  // on the way back ("PKCE code verifier not found").
  const here = url.origin;
  if (origin !== here && !here.includes("localhost") && !here.includes("127.0.0.1")) {
    const res = NextResponse.redirect(`${origin}${url.pathname}${url.search}`);
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  }

  if (provider !== "google") {
    return NextResponse.json(
      { success: false, error: "Unsupported provider" },
      { status: 400 }
    );
  }

  // Municipal computers block *.supabase.co, so when the Google client is configured here the site
  // talks to Google itself and the browser never visits Supabase (see lib/auth/google-direct.ts).
  if (googleDirectEnabled()) {
    const nonce = randomToken();
    const csrf = randomToken();
    let state: string;
    try {
      state = sealGoogleState({ nonce, csrf, intent, redirect: redirectTo, landingId, invite });
    } catch (err) {
      console.error("Google sign-in: could not seal state:", err);
      return NextResponse.json({ success: false, error: "Failed to start OAuth" }, { status: 500 });
    }
    const res = NextResponse.redirect(
      buildGoogleAuthUrl({
        clientId: googleClientId(),
        redirectUri: `${origin}${GOOGLE_CALLBACK_PATH}`,
        state,
        nonceHash: hashNonce(nonce),
      })
    );
    res.cookies.set(GOOGLE_STATE_COOKIE, csrf, {
      httpOnly: true,
      // Google returns with a cross-site POST (form_post): a Lax cookie would not come along.
      secure: origin.startsWith("https://"),
      sameSite: origin.startsWith("https://") ? "none" : "lax",
      path: GOOGLE_CALLBACK_PATH,
      maxAge: 15 * 60,
    });
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  }

  const callbackParams = new URLSearchParams({
    redirect: redirectTo,
    intent,
  });
  if (landingId) callbackParams.set("landingId", landingId);
  if (invite) callbackParams.set("invite", invite);
  callbackParams.set("is", signIntent(intent));

  const supabase = await getSupabaseServer();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${origin}/auth/callback?${callbackParams.toString()}`,
    },
  });

  if (error || !data?.url) {
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to start OAuth" },
      { status: 500 }
    );
  }

  // Also send the code verifier along with the person, sealed, in case the cookie does not come back.
  let target = data.url;
  try {
    const verifier = readVerifierCookie(
      (await cookies()).get(verifierCookieName(process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""))?.value
    );
    if (verifier) {
      const authorize = new URL(data.url);
      const back = authorize.searchParams.get("redirect_to");
      if (back) {
        const backUrl = new URL(back);
        backUrl.searchParams.set("fs", sealVerifier(verifier));
        authorize.searchParams.set("redirect_to", backUrl.toString());
        target = authorize.toString();
      }
    }
  } catch (err) {
    console.error("OAuth: could not seal the code verifier (cookie only):", err);
  }

  const res = NextResponse.redirect(target);
  // carries the sign-in cookie: never cache it
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
