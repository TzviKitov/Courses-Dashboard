import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import {
  buildGoogleAuthUrl,
  csrfMatches,
  DEFAULT_GOOGLE_CLIENT_ID,
  googleClientId,
  googleDirectEnabled,
  hashNonce,
  sealGoogleState,
  unsealGoogleState,
} from "../lib/auth/google-direct";

process.env.SUPABASE_SERVICE_ROLE_KEY = "test-secret-key";

const STATE = { nonce: "n".repeat(43), csrf: "c".repeat(43), intent: "student", redirect: "/l/abc", landingId: "abc" };

describe("direct Google sign-in (no *.supabase.co in the browser)", () => {
  it("is on by default with the Supabase Google client, off with GOOGLE_DIRECT_SIGNIN=off", () => {
    const env = (e: Record<string, string>) => e as unknown as NodeJS.ProcessEnv;
    assert.equal(googleDirectEnabled(env({})), true);
    assert.equal(googleClientId(env({})), DEFAULT_GOOGLE_CLIENT_ID);
    assert.ok(DEFAULT_GOOGLE_CLIENT_ID.startsWith("839548922223-"));
    assert.equal(googleClientId(env({ GOOGLE_CLIENT_ID: " other " })), "other");
    assert.equal(googleDirectEnabled(env({ GOOGLE_DIRECT_SIGNIN: "OFF" })), false);
  });

  it("state round-trips, and rejects tampering and expiry", () => {
    const sealed = sealGoogleState(STATE, 1_000);
    assert.deepEqual(unsealGoogleState(sealed, 2_000), STATE);
    assert.equal(unsealGoogleState(sealed, 1_000 + 16 * 60 * 1000), null);
    const raw = Buffer.from(sealed, "base64url");
    raw[raw.length - 1] ^= 1;
    assert.equal(unsealGoogleState(raw.toString("base64url"), 2_000), null);
    assert.equal(unsealGoogleState("garbage", 2_000), null);
    assert.equal(unsealGoogleState(null), null);
  });

  it("the raw nonce never goes to Google, only its hex SHA-256 (what Supabase checks)", () => {
    const u = new URL(
      buildGoogleAuthUrl({ clientId: "cid", redirectUri: "https://site.test/auth/google/callback", state: "s", nonceHash: hashNonce(STATE.nonce) })
    );
    assert.equal(u.origin + u.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
    assert.equal(u.searchParams.get("redirect_uri"), "https://site.test/auth/google/callback");
    assert.equal(u.searchParams.get("response_type"), "id_token");
    assert.equal(u.searchParams.get("response_mode"), "form_post");
    assert.equal(u.searchParams.get("scope"), "openid email profile");
    assert.equal(u.searchParams.get("nonce"), createHash("sha256").update(STATE.nonce).digest("hex"));
    assert.ok(!u.toString().includes(STATE.nonce));
    assert.ok(!u.toString().includes("supabase"));
  });

  it("csrf check needs the same value in the cookie", () => {
    assert.equal(csrfMatches("abc", "abc"), true);
    assert.equal(csrfMatches("abc", "abd"), false);
    assert.equal(csrfMatches("abc", "ab"), false);
    assert.equal(csrfMatches("abc", undefined), false);
  });
});

describe("signed OAuth intent on /auth/callback", async () => {
  const { signIntent, trustedIntent } = await import("../lib/auth/signed-intent");
  it("keeps a signed known intent", () => {
    assert.equal(trustedIntent("student", signIntent("student")), "student");
    assert.equal(trustedIntent("instructor", signIntent("instructor")), "instructor");
  });
  it("treats unsigned, altered or unknown intents as a plain login", () => {
    assert.equal(trustedIntent("student", null), "login");
    assert.equal(trustedIntent("instructor", signIntent("student")), "login");
    assert.equal(trustedIntent("instructor_signup", signIntent("instructor_signup")), "login");
    assert.equal(trustedIntent(null, "x"), "login");
  });
});
