import { NextResponse } from "next/server";
import { sanitizeRedirectPath } from "@/lib/auth/guards";
import { finishOAuthSignIn, redirectKeepingCookies } from "@/lib/auth/finish-sign-in";
import { trustedIntent } from "@/lib/auth/signed-intent";
import {
  createSupabaseRouteHandlerClient,
  getAuthOrigin,
} from "@/lib/supabase/ssr";

/**
 * OAuth callback: exchange code, apply intent (instructor/student/login/link), redirect.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  // Only an intent signed by /auth/oauth counts; anything else is a plain login (see signed-intent).
  const intent = trustedIntent(url.searchParams.get("intent"), url.searchParams.get("is"));
  const redirect = sanitizeRedirectPath(
    url.searchParams.get("redirect") || "/dashboard"
  );
  const origin = getAuthOrigin(req);

  if (!code) {
    // The provider (for example Microsoft) can send the person back with an error instead of a code,
    // such as "admin approval required" or "no email from the provider". Say so instead of
    // silently landing on the home page.
    const providerError = url.searchParams.get("error_description") || url.searchParams.get("error");
    if (providerError) {
      const code2 = url.searchParams.get("error_code") || url.searchParams.get("error") || "provider_error";
      console.error("OAuth provider returned an error:", providerError);
      const res = NextResponse.redirect(
        `${origin}/auth/login?error=${encodeURIComponent("הכניסה לא הושלמה. נסו שוב, או היכנסו עם מייל וסיסמה.")}&why=${encodeURIComponent(code2.slice(0, 60))}`
      );
      res.headers.set("Cache-Control", "private, no-store");
      return res;
    }
    return NextResponse.redirect(`${origin}${redirect}`);
  }

  let response = NextResponse.redirect(`${origin}${redirect}`);
  response.headers.set("Cache-Control", "private, no-store");

  const supabase = await createSupabaseRouteHandlerClient(response, url.searchParams.get("fs"));
  const { data: sessionData, error } =
    await supabase.auth.exchangeCodeForSession(code);

  if (error || !sessionData.user) {
    console.error("OAuth exchange failed:", error);
    // The callback ran twice (a reload, or the browser opened it again): the first run already
    // signed the person in, so carry on instead of showing an error.
    const { data: current } = await supabase.auth.getUser();
    if (current.user) {
      return response;
    }
    response = NextResponse.redirect(
      `${origin}/auth/login?error=${encodeURIComponent("הכניסה עם Google לא הושלמה. נסו שוב, ואם זה חוזר, היכנסו עם מייל וסיסמה.")}&why=${encodeURIComponent(error?.name || error?.message?.slice(0, 40) || "unknown")}`
    );
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }

  const dest = await finishOAuthSignIn({ user: sessionData.user, intent, redirect, origin, invite: url.searchParams.get("invite") });
  return redirectKeepingCookies(dest, response);
}
