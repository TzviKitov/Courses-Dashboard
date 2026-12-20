import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * The OAuth return address (/auth/callback?intent=...) is in the browser's hands, so the
 * intent in it is signed when /auth/oauth starts the sign-in and checked on the way back.
 * An unsigned or altered intent counts as a plain "login".
 *
 * Instructor self-signup by email does not need it: the callback reads that from the account's
 * own metadata (signup_intent), which the person cannot set through the URL.
 */

const KNOWN = new Set(["login", "student", "instructor", "link"]);

function key(): Buffer {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("signed intent: server secret is missing");
  return createHmac("sha256", "oauth-intent").update(secret).digest();
}

export function signIntent(intent: string): string {
  return createHmac("sha256", key()).update(`intent:${intent}`).digest("base64url");
}

/** The intent if its signature is valid and it is one we know, otherwise "login". */
export function trustedIntent(intent: string | null | undefined, sig: string | null | undefined): string {
  if (!intent || !sig || !KNOWN.has(intent)) return "login";
  try {
    const want = Buffer.from(signIntent(intent));
    const got = Buffer.from(sig);
    return want.length === got.length && timingSafeEqual(want, got) ? intent : "login";
  } catch {
    return "login";
  }
}
