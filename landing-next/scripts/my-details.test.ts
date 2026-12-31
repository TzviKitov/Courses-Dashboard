import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cleanMyDetails } from "../lib/auth/my-details";

describe("guide's saved details", () => {
  it("keeps good values and trims them", () => {
    assert.deepEqual(
      cleanMyDetails({ displayName: "  דנה  כהן ", phone: "050-1234567", jobTitle: "רכזת תוכנית", contactEmail: "dana@example.org" }),
      { displayName: "דנה כהן", phone: "050-1234567", jobTitle: "רכזת תוכנית", contactEmail: "dana@example.org" }
    );
  });
  it("drops a bad email and a phone without enough digits", () => {
    const d = cleanMyDetails({ displayName: "x", phone: "abc", jobTitle: "", contactEmail: "not-an-email" });
    assert.equal(d.phone, "");
    assert.equal(d.contactEmail, "");
  });
  it("ignores non-text values and caps the length", () => {
    const d = cleanMyDetails({ displayName: 5, jobTitle: "ת".repeat(500) });
    assert.equal(d.displayName, "");
    assert.equal(d.jobTitle.length, 80);
  });
});
