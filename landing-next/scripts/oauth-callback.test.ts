import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createServerClient } from "@supabase/ssr";
import {
  makeVerifierCookieValue,
  readVerifierCookie,
  sealVerifier,
  unsealVerifier,
  verifierCookieName,
  withRecoveredVerifier,
} from "../lib/auth/pkce-state";

process.env.SUPABASE_SERVICE_ROLE_KEY = "test-secret-key";

/**
 * Sign-in with Google when the browser comes back WITHOUT the code-verifier cookie:
 * uses the real Supabase client with a fake network.
 */

const REF = "abcdefgh";
const SUPABASE_URL = `https://${REF}.supabase.co`;
const VERIFIER = "v".repeat(64);

const goodSession = {
  access_token: "eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjk5OTk5OTk5OTl9.x",
  refresh_token: "fresh",
  expires_in: 3600,
  expires_at: 9999999999,
  token_type: "bearer",
  user: { id: "123e4567-e89b-42d3-a456-426614174000", aud: "authenticated", email: "a@b.c", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" },
};

/** The fake server only accepts the exchange when it gets the right verifier. */
function fakeFetch(): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const json = (status: number, body: unknown) =>
      new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (url.includes("grant_type=pkce")) {
      const body = JSON.parse(String(init?.body ?? "{}")) as { code_verifier?: string };
      return body.code_verifier === VERIFIER ? json(200, goodSession) : json(400, { error_code: "validation_failed", msg: "bad verifier" });
    }
    return json(404, {});
  }) as typeof fetch;
}

function exchange(cookies: { name: string; value: string }[], sealed?: string | null) {
  const visible = sealed ? withRecoveredVerifier(cookies, sealed, SUPABASE_URL).cookies : cookies;
  const client = createServerClient(SUPABASE_URL, "anon", {
    cookies: { getAll: () => visible, setAll: () => {} },
    global: { fetch: fakeFetch() },
  });
  return client.auth.exchangeCodeForSession("code123");
}

describe("OAuth callback without the verifier cookie", () => {
  it("the problem: no cookie, the exchange fails", async () => {
    const { error } = await exchange([]);
    assert.ok(error);
    assert.match(String(error?.message), /verifier/i);
  });

  it("the fix: the sealed verifier that travelled with the person completes the sign-in", async () => {
    const { data, error } = await exchange([], sealVerifier(VERIFIER));
    assert.equal(error, null);
    assert.ok(data.session);
  });

  it("the normal case still works with the cookie alone", async () => {
    const cookie = { name: verifierCookieName(SUPABASE_URL), value: makeVerifierCookieValue(VERIFIER) };
    const { error } = await exchange([cookie]);
    assert.equal(error, null);
  });

  it("the cookie wins over the sealed value", () => {
    const cookie = { name: verifierCookieName(SUPABASE_URL), value: makeVerifierCookieValue("other") };
    const out = withRecoveredVerifier([cookie], sealVerifier(VERIFIER), SUPABASE_URL);
    assert.equal(out.recovered, false);
    assert.equal(readVerifierCookie(out.cookies[0].value), "other");
  });
});

describe("sealed verifier", () => {
  it("round-trips, and nothing readable is in the text", () => {
    const sealed = sealVerifier(VERIFIER);
    assert.equal(unsealVerifier(sealed), VERIFIER);
    assert.ok(!sealed.includes(VERIFIER));
    assert.ok(!Buffer.from(sealed, "base64url").toString("utf8").includes(VERIFIER));
  });
  it("rejects tampering, junk, an expired value and the wrong secret", () => {
    const sealed = sealVerifier(VERIFIER);
    const flipped = sealed.slice(0, -3) + (sealed.endsWith("AAA") ? "BBB" : "AAA");
    assert.equal(unsealVerifier(flipped), null);
    assert.equal(unsealVerifier("junk"), null);
    assert.equal(unsealVerifier(null), null);
    assert.equal(unsealVerifier(sealVerifier(VERIFIER, Date.now() - 16 * 60 * 1000)), null);
    process.env.SUPABASE_SERVICE_ROLE_KEY = "another-secret";
    assert.equal(unsealVerifier(sealed), null);
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-secret-key";
  });
  it("reads the cookie format the Supabase client writes", () => {
    assert.equal(readVerifierCookie(makeVerifierCookieValue(VERIFIER)), VERIFIER);
    assert.equal(readVerifierCookie("not json"), null);
    assert.equal(readVerifierCookie(undefined), null);
  });
});
