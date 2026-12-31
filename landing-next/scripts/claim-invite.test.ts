import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canClaimInvite } from "../lib/auth/claim-invite-rules";

const fresh = { last_sign_in_at: null, user_metadata: {} };
const admin = { role: "admin", status: "active" };

describe("an invitation moves to the Google account only while it is unused", () => {
  it("an unused guide or admin invitation can be claimed, also by a registered student", () => {
    assert.equal(canClaimInvite({ invitedUser: fresh, invited: admin, mine: null }), true);
    assert.equal(canClaimInvite({ invitedUser: fresh, invited: { role: "instructor", status: "active" }, mine: { status: "active" } }), true);
  });
  it("a half finished password setup still counts as unused", () => {
    const half = { last_sign_in_at: "2026-12-28T07:00:00Z", user_metadata: { needs_password: true } };
    assert.equal(canClaimInvite({ invitedUser: half, invited: admin, mine: null }), true);
  });
  it("a used, closed or student account cannot be claimed", () => {
    const used = { last_sign_in_at: "2026-12-28T07:00:00Z", user_metadata: {} };
    assert.equal(canClaimInvite({ invitedUser: used, invited: admin, mine: null }), false);
    assert.equal(canClaimInvite({ invitedUser: fresh, invited: { role: "admin", status: "disabled" }, mine: null }), false);
    assert.equal(canClaimInvite({ invitedUser: fresh, invited: { role: "student", status: "active" }, mine: null }), false);
  });
  it("a disabled person cannot come back through an invitation", () => {
    assert.equal(canClaimInvite({ invitedUser: fresh, invited: admin, mine: { status: "disabled" } }), false);
  });
});
