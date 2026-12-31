import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Sign-in with Google / Microsoft must not depend on one cookie surviving the trip.
 *
 * When sign-in starts we save a secret "code verifier" in a cookie, and Google sends the person
 * back to /auth/callback, which needs it. If the browser comes back without that cookie (another
 * browser context, a privacy setting, an in-app browser, a cleared cookie) the sign-in died with
 * "PKCE code verifier not found".
 *
 * So the verifier also travels with the person, sealed: encrypted and signed with a server
 * secret (AES-256-GCM), valid for 15 minutes. Nobody can read or change it, and it is only used
 * when the cookie is missing.
 */

const TTL_MS = 15 * 60 * 1000;

function key(): Buffer {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("pkce state: server secret is missing");
  return createHash("sha256").update(`pkce-state:${secret}`).digest();
}

export function sealVerifier(verifier: string, now = Date.now()): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify({ v: verifier, e: now + TTL_MS }), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

/** The verifier inside a sealed value, or null (tampered, expired, or no secret). */
export function unsealVerifier(sealed: string | null | undefined, now = Date.now()): string | null {
  if (!sealed) return null;
  try {
    const raw = Buffer.from(sealed, "base64url");
    if (raw.length < 29) return null;
    const decipher = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const text = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
    const data = JSON.parse(text) as { v?: unknown; e?: unknown };
    if (typeof data.v !== "string" || typeof data.e !== "number" || data.e < now) return null;
    return data.v;
  } catch {
    return null;
  }
}

/** Name of the cookie the Supabase client reads the verifier from. */
export function verifierCookieName(supabaseUrl: string): string {
  return `sb-${new URL(supabaseUrl).hostname.split(".")[0]}-auth-token-code-verifier`;
}

/** The verifier stored in a verifier cookie value ("base64-" + base64url(JSON string)). */
export function readVerifierCookie(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const json = value.startsWith("base64-") ? Buffer.from(value.slice(7), "base64url").toString("utf8") : value;
    const parsed = JSON.parse(json) as unknown;
    return typeof parsed === "string" && parsed ? parsed : null;
  } catch {
    return null;
  }
}

export function makeVerifierCookieValue(verifier: string): string {
  return "base64-" + Buffer.from(JSON.stringify(verifier), "utf8").toString("base64url");
}

/**
 * The cookies the callback should see: the browser's own, plus the verifier from the sealed
 * value when the browser did not bring one.
 */
export function withRecoveredVerifier<T extends { name: string; value: string }>(
  cookies: T[],
  sealed: string | null | undefined,
  supabaseUrl: string
): { cookies: (T | { name: string; value: string })[]; recovered: boolean } {
  const name = verifierCookieName(supabaseUrl);
  if (cookies.some((c) => c.name === name && readVerifierCookie(c.value))) {
    return { cookies, recovered: false };
  }
  const verifier = unsealVerifier(sealed);
  if (!verifier) return { cookies, recovered: false };
  return {
    cookies: [...cookies.filter((c) => c.name !== name), { name, value: makeVerifierCookieValue(verifier) }],
    recovered: true,
  };
}
