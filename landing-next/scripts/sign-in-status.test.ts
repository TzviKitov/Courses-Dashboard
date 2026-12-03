import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { countNeverSignedIn, formatLastSignIn, signInState } from "../lib/admin/sign-in-status";

describe("who signed in and who is stuck", () => {
  const now = new Date("2026-12-10T12:00:00Z");

  it("tells never from signed in", () => {
    assert.equal(signInState(null), "never");
    assert.equal(signInState(undefined), "never");
    assert.equal(signInState("2026-12-01T08:00:00Z"), "signed_in");
  });

  it("writes the last sign-in in plain Hebrew", () => {
    assert.equal(formatLastSignIn(null, now), "עוד לא נכנס/ה");
    assert.equal(formatLastSignIn("2026-12-10T08:00:00Z", now), "היום");
    assert.equal(formatLastSignIn("2026-12-09T08:00:00Z", now), "אתמול");
    assert.equal(formatLastSignIn("2026-12-05T08:00:00Z", now), "לפני 5 ימים");
    assert.ok(/\d/.test(formatLastSignIn("2026-10-01T08:00:00Z", now)));
    assert.equal(formatLastSignIn("not a date", now), "עוד לא נכנס/ה");
  });

  it("counts only accounts that can sign in (not pending requests, not students)", () => {
    const rows = [
      { lastSignInAt: "2026-12-01T00:00:00Z", status: "active", role: "instructor" },
      { lastSignInAt: null, status: "active", role: "instructor" },
      { lastSignInAt: null, status: "active", role: "admin" },
      { lastSignInAt: null, status: "pending", role: "instructor" },
      { lastSignInAt: null, status: "active", role: "student" },
    ];
    assert.deepEqual(countNeverSignedIn(rows), { never: 2, total: 3 });
  });
});
