import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { finishOAuthSignIn, redirectKeepingCookies } from "@/lib/auth/finish-sign-in";
import {
  csrfMatches,
  GOOGLE_CALLBACK_PATH,
  GOOGLE_STATE_COOKIE,
  googleDirectEnabled,
  unsealGoogleState,
} from "@/lib/auth/google-direct";
import { sanitizeRedirectPath } from "@/lib/auth/guards";
import { createSupabaseRouteHandlerClient, getAuthOrigin } from "@/lib/supabase/ssr";

/**
 * Google posts the person back here with an ID token (direct Google sign-in, see
 * lib/auth/google-direct.ts). The token is handed to Supabase on the server, which checks
 * Google's signature, the audience (our client ID) and the nonce. The browser never talks to
 * *.supabase.co.
 *
 * Redirects use 303 so the browser follows them with GET after this POST.
 */
const RETRY = "הכניסה עם Google לא הושלמה. נסו שוב, ואם זה חוזר, היכנסו עם מייל וסיסמה.";

function failure(origin: string, message: string, why: string) {
  const res = NextResponse.redirect(
    `${origin}/auth/login?error=${encodeURIComponent(message)}&why=${encodeURIComponent(why.slice(0, 60))}`,
    303
  );
  res.cookies.set(GOOGLE_STATE_COOKIE, "", { path: GOOGLE_CALLBACK_PATH, maxAge: 0 });
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}

export async function POST(req: Request) {
  const origin = getAuthOrigin(req);
  if (!googleDirectEnabled()) return failure(origin, RETRY, "google_direct_off");

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return failure(origin, RETRY, "no_form");
  }
  const field = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" ? v : null;
  };

  // The person cancelled, or Google refused (for example an account policy).
  const providerError = field("error");
  if (providerError) {
    if (providerError === "access_denied") return failure(origin, "הכניסה עם Google בוטלה.", providerError);
    console.error("Google sign-in returned an error:", providerError);
    return failure(origin, "הכניסה לא הושלמה: " + providerError.slice(0, 200), providerError);
  }

  const idToken = field("id_token");
  const state = unsealGoogleState(field("state"));
  if (!idToken || !state) return failure(origin, RETRY, !idToken ? "no_token" : "bad_state");

  const cookieStore = await cookies();
  if (!csrfMatches(state.csrf, cookieStore.get(GOOGLE_STATE_COOKIE)?.value)) {
    return failure(origin, RETRY, "state_cookie");
  }

  const redirect = sanitizeRedirectPath(state.redirect || "/dashboard");
  const response = NextResponse.redirect(`${origin}${redirect}`, 303);
  const supabase = await createSupabaseRouteHandlerClient(response);
  const { data, error } = await supabase.auth.signInWithIdToken({
    provider: "google",
    token: idToken,
    nonce: state.nonce,
  });
  if (error || !data.user) {
    console.error("Google sign-in: Supabase refused the ID token:", error);
    return failure(origin, RETRY, error?.code || error?.name || "id_token");
  }

  const dest = await finishOAuthSignIn({ user: data.user, intent: state.intent, redirect, origin, invite: state.invite });
  const out = redirectKeepingCookies(dest, response, 303);
  out.cookies.set(GOOGLE_STATE_COOKIE, "", { path: GOOGLE_CALLBACK_PATH, maxAge: 0 });
  return out;
}

/** Google always posts here; a plain visit (a reload, an old tab) goes back to sign-in. */
export async function GET(req: Request) {
  return failure(getAuthOrigin(req), RETRY, "callback_get");
}
