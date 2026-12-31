import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildWelcomeLink, createWelcomeToken, readWelcomeToken } from "../lib/auth/welcome-token";

process.env.SUPABASE_SERVICE_ROLE_KEY = "test-secret-key";
const ID = "123e4567-e89b-42d3-a456-426614174000";

describe("welcome token", () => {
  it("round-trips and is the same every time (permanent)", () => {
    assert.equal(createWelcomeToken(ID), createWelcomeToken(ID));
    assert.equal(readWelcomeToken(createWelcomeToken(ID)), ID);
  });
  it("rejects a tampered id, a tampered signature and junk", () => {
    const t = createWelcomeToken(ID);
    const other = "223e4567-e89b-42d3-a456-426614174000";
    assert.equal(readWelcomeToken(other + t.slice(ID.length)), null);
    assert.equal(readWelcomeToken(t.slice(0, -2) + "xx"), null);
    assert.equal(readWelcomeToken("nonsense"), null);
    assert.equal(readWelcomeToken(null), null);
  });
  it("link points at the welcome page on the given origin", () => {
    assert.match(buildWelcomeLink("https://example.org/", ID), /^https:\/\/example\.org\/auth\/welcome\?t=/);
  });
});
