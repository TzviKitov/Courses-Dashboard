import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Google sign-in without the browser ever visiting *.supabase.co.
 *
 * The Jerusalem municipality's web filter blocks *.supabase.co. Supabase's own OAuth flow sends the
 * browser to <project>.supabase.co/auth/v1/authorize and Google sends it back to
 * <project>.supabase.co/auth/v1/callback, so Google sign-in was blocked on municipal computers
 * (email + password worked, because it goes through this site's /sb proxy).
 *
 * Here the site talks to Google itself:
 *   1. /auth/oauth sends the person to accounts.google.com, asking for an ID token
 *      (response_type=id_token) posted back to this site's /auth/google/callback (form_post).
 *   2. That route checks the state and hands the token to Supabase on the server
 *      (signInWithIdToken, which verifies Google's signature, audience and nonce).
 * The browser only sees this site and Google. No client secret is needed.
 *
 * On by default with Avuyoyo's own Google OAuth client (DEFAULT_GOOGLE_CLIENT_ID; a client ID is public,
 * it is in every Google sign-in address). GOOGLE_CLIENT_ID overrides it.
 * GOOGLE_DIRECT_SIGNIN=off goes back to Supabase's own flow.
 *
 * Before deploying: the client ID must be in Supabase → Auth → Providers → Google → Client IDs
 * (or Supabase refuses the token), and this site's /auth/google/callback must be an Authorized
 * redirect URI of the client in Google Cloud Console (or Google answers redirect_uri_mismatch).
 */

export const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
/** Avuyoyo's own OAuth client (Google Cloud project avuyoyo-login, account abuyoyo.curses). Public identifier.
 * It must be listed in Supabase → Auth → Providers → Google → Client IDs. */
export const DEFAULT_GOOGLE_CLIENT_ID =
  "839548922223-j27ha46dgrk6c5d2orvnm4ejtbuenrg5.apps.googleusercontent.com";
export const GOOGLE_CALLBACK_PATH = "/auth/google/callback";
/** Binds the state to the browser that started the sign-in (against login CSRF). */
export const GOOGLE_STATE_COOKIE = "av-google-state";

const TTL_MS = 15 * 60 * 1000;

export type GoogleState = {
  /** Raw nonce. Google gets its SHA-256, Supabase gets this to check the ID token. */
  nonce: string;
  /** Random value also kept in GOOGLE_STATE_COOKIE. */
  csrf: string;
  intent: string;
  redirect: string;
  landingId: string;
  /** Welcome-link token, when Google was chosen from an invitation. */
  invite?: string;
};

export function googleClientId(env: NodeJS.ProcessEnv = process.env): string {
  return env.GOOGLE_CLIENT_ID?.trim() || DEFAULT_GOOGLE_CLIENT_ID;
}

export function googleDirectEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env.GOOGLE_DIRECT_SIGNIN || "").trim().toLowerCase() !== "off" && Boolean(googleClientId(env));
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** Supabase (GoTrue) compares the ID token's nonce with the hex SHA-256 of the raw nonce. */
export function hashNonce(raw: string): string {
  return createHash("sha256").update(raw, "utf8").digest("hex");
}

function key(): Buffer {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("google state: server secret is missing");
  return createHash("sha256").update(`google-state:${secret}`).digest();
}

/** Encrypted and signed (AES-256-GCM), valid 15 minutes. */
export function sealGoogleState(state: GoogleState, now = Date.now()): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify({ ...state, e: now + TTL_MS }), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

/** The state inside a sealed value, or null (tampered, expired, malformed or no secret). */
export function unsealGoogleState(sealed: string | null | undefined, now = Date.now()): GoogleState | null {
  if (!sealed) return null;
  try {
    const raw = Buffer.from(sealed, "base64url");
    if (raw.length < 29) return null;
    const decipher = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const text = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
    const d = JSON.parse(text) as Record<string, unknown>;
    if (typeof d.e !== "number" || d.e < now) return null;
    for (const k of ["nonce", "csrf", "intent", "redirect", "landingId"]) {
      if (typeof d[k] !== "string") return null;
    }
    return {
      nonce: d.nonce as string,
      csrf: d.csrf as string,
      intent: d.intent as string,
      redirect: d.redirect as string,
      landingId: d.landingId as string,
      ...(typeof d.invite === "string" && d.invite ? { invite: d.invite } : {}),
    };
  } catch {
    return null;
  }
}

/** Constant-time comparison of the state's csrf value with the cookie. */
export function csrfMatches(fromState: string, fromCookie: string | null | undefined): boolean {
  if (!fromCookie || !fromState) return false;
  const a = Buffer.from(fromState);
  const b = Buffer.from(fromCookie);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function buildGoogleAuthUrl(opts: {
  clientId: string;
  redirectUri: string;
  state: string;
  nonceHash: string;
}): string {
  const u = new URL(GOOGLE_AUTH_URL);
  u.searchParams.set("client_id", opts.clientId);
  u.searchParams.set("redirect_uri", opts.redirectUri);
  u.searchParams.set("response_type", "id_token");
  u.searchParams.set("response_mode", "form_post");
  u.searchParams.set("scope", "openid email profile");
  u.searchParams.set("state", opts.state);
  u.searchParams.set("nonce", opts.nonceHash);
  u.searchParams.set("prompt", "select_account");
  return u.toString();
}
