import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { needsUpgrade, roleRank } from "../lib/admin/elevate-account";
import { buildInstructorInviteEmail } from "../lib/email/auth-emails";

describe("one account per email, the highest permission wins", () => {
  it("ranks admin above instructor above student", () => {
    assert.ok(roleRank("admin") > roleRank("instructor"));
    assert.ok(roleRank("instructor") > roleRank("student"));
    assert.equal(roleRank(undefined), 0);
  });
  it("lifts only upward, never down, and not sideways", () => {
    assert.equal(needsUpgrade("instructor", "admin"), true);
    assert.equal(needsUpgrade("student", "instructor"), true);
    assert.equal(needsUpgrade("student", "admin"), true);
    assert.equal(needsUpgrade("admin", "admin"), false);
    assert.equal(needsUpgrade("admin", "instructor"), false);
    assert.equal(needsUpgrade("instructor", "instructor"), false);
    assert.equal(needsUpgrade(null, "instructor"), true);
  });
  it("the admin invitation says so, and the guide invitation is unchanged", () => {
    const admin = buildInstructorInviteEmail({ displayName: "דנה", joinUrl: "https://x.test/auth/welcome?t=1", role: "admin" });
    assert.match(admin.subject, /ניהול/);
    assert.match(admin.text, /ניהול/);
    const guide = buildInstructorInviteEmail({ displayName: "דנה", joinUrl: "https://x.test/auth/welcome?t=1" });
    assert.match(guide.subject, /צוות המדריכים/);
    assert.doesNotMatch(guide.subject, /ניהול/);
  });
});
