import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TRASH_DAYS, daysLeft } from "../lib/landings/trash";

describe("trash keeps a deleted activity for 30 days", () => {
  const now = new Date("2026-12-31T12:00:00Z");
  it("counts the days that are left", () => {
    assert.equal(TRASH_DAYS, 30);
    assert.equal(daysLeft("2026-12-31T11:00:00Z", now), 30);
    assert.equal(daysLeft("2026-12-21T12:00:00Z", now), 20);
    assert.equal(daysLeft("2026-12-02T12:00:00Z", now), 1);
  });
  it("is zero after 30 days", () => {
    assert.equal(daysLeft("2026-12-01T12:00:00Z", now), 0);
    assert.equal(daysLeft("2026-06-01T12:00:00Z", now), 0);
  });
});
