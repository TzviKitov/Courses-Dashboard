import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * A permanent personal link for a guide: /auth/welcome?t=<token>.
 *
 * The token only says WHO the link belongs to (the user id, signed by the server). It never
 * expires and opening it spends nothing, so mail scanners, a second click or an old invitation
 * can never break it. What the link may do is decided when it is opened: a person who never
 * signed in can set a password; everyone else gets "sign in" or "send me a new link".
 */

function key(): string {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("welcome link: server secret is missing");
  return `welcome-link:${secret}`;
}

function sign(userId: string): string {
  return createHmac("sha256", key()).update(userId).digest("base64url");
}

export function createWelcomeToken(userId: string): string {
  return `${userId}.${sign(userId)}`;
}

/** The user id inside a valid token, or null. */
export function readWelcomeToken(token: string | null | undefined): string | null {
  if (!token) return null;
  const dot = token.lastIndexOf(".");
  if (dot < 1) return null;
  const userId = token.slice(0, dot);
  const given = token.slice(dot + 1);
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return null;
  let expected: string;
  try {
    expected = sign(userId);
  } catch {
    return null; // no server secret configured: treat every link as unknown
  }
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return userId;
}

export function buildWelcomeLink(origin: string, userId: string): string {
  return `${origin.replace(/\/$/, "")}/auth/welcome?t=${encodeURIComponent(createWelcomeToken(userId))}`;
}
