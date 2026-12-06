import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildInstructorInviteEmail } from "../lib/email/auth-emails";

describe("reminder invitation email", () => {
  const base = { displayName: "דנה", inviterName: "אלירן", joinUrl: "https://example.org/auth/welcome?t=abc" };
  it("says to ignore it if the person already got in, and keeps the link", () => {
    const m = buildInstructorInviteEmail({ ...base, reminder: true });
    assert.match(m.subject, /^תזכורת/);
    for (const part of [m.html, m.text]) {
      assert.match(part, /אם כבר התחברתם למערכת בהצלחה, אנא אל תתייחסו למייל זה/);
      assert.ok(part.includes("https://example.org/auth/welcome?t=abc") || part.includes("auth/welcome?t=abc"));
    }
  });
  it("the first invitation is unchanged", () => {
    const m = buildInstructorInviteEmail(base);
    assert.doesNotMatch(m.subject, /תזכורת/);
    assert.doesNotMatch(m.html, /אל תתייחסו/);
  });
});
