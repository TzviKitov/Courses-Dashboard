import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { contactViewFor, isContactPublic } from "../lib/landings/contact-visibility";

const course = { instructorName: "דנה כהן", role: "רכזת", contactPhone: "050-1234567", contactEmail: "dana@example.org" };

describe("contact details on the public site", () => {
  it("older pages (no setting) stay public", () => {
    assert.equal(isContactPublic({}), true);
    assert.equal(isContactPublic({ showContactPublicly: true }), true);
    assert.equal(isContactPublic({ showContactPublicly: false }), false);
  });

  it("public: everyone sees the phone, nothing else changes", () => {
    for (const staff of [false, true]) {
      assert.deepEqual(contactViewFor({ ...course, showContactPublicly: true }, staff), { text: "050-1234567", staffOnly: false });
    }
    assert.equal(contactViewFor({ contactEmail: "x@y.z" }, false), null);
  });

  it("hidden: the public sees nothing, staff see everything marked staff-only", () => {
    const hidden = { ...course, showContactPublicly: false };
    assert.equal(contactViewFor(hidden, false), null);
    assert.deepEqual(contactViewFor(hidden, true), {
      text: "דנה כהן, רכזת · 050-1234567 · dana@example.org",
      staffOnly: true,
    });
    assert.equal(contactViewFor({ showContactPublicly: false }, true), null);
  });
});
