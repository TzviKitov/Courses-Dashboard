import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { matchStaff } from "../lib/staff/search";

const rows = [
  { id: "1", display_name: "חיותי כהן", role: "instructor", status: "active", email: "hayuti@example.org" },
  { id: "2", display_name: "חיים לוי", role: "instructor", status: "active", email: "haim@example.org" },
  { id: "3", display_name: "דנה", role: "admin", status: "active", email: "dana.hay@example.org" },
  { id: "4", display_name: "חיה (ממתינה)", role: "instructor", status: "pending", email: "pending@example.org" },
  { id: "5", display_name: "חיה תלמידה", role: "student", status: "active", email: "student@example.org" },
  { id: "6", display_name: "חיוך", role: "instructor", status: "active", email: null },
] as Parameters<typeof matchStaff>[0];

describe("suggestions for inviting a co-guide", () => {
  it("finds active guides and admins by name, and by email", () => {
    assert.deepEqual(matchStaff(rows, "חיות").map((s) => s.email), ["hayuti@example.org"]);
    assert.deepEqual(matchStaff(rows, "hay").map((s) => s.email).sort(), ["dana.hay@example.org", "hayuti@example.org"]);
  });
  it("names rank before emails", () => {
    const out = matchStaff(rows, "חי");
    assert.equal(out[0].name.startsWith("חי"), true);
  });
  it("never suggests pending people, students, people without an email, or the person asking", () => {
    const all = matchStaff(rows, "חי", "1").map((s) => s.email);
    assert.ok(!all.includes("pending@example.org"));
    assert.ok(!all.includes("student@example.org"));
    assert.ok(!all.includes("hayuti@example.org"));
    assert.equal(all.length, 1);
  });
  it("lists everyone before typing, guides of the activity's areas first", () => {
    const worked = new Map([["2", new Set(["אזור צפון", "חדשנות"])], ["3", new Set(["אזור צפון"])]]);
    const out = matchStaff(rows, "", undefined, ["אזור צפון", "חדשנות"], worked);
    assert.deepEqual(out.map((s) => s.email), ["haim@example.org", "dana.hay@example.org", "hayuti@example.org"]);
    assert.deepEqual(out[0].shared, ["אזור צפון", "חדשנות"]);
  });
  it("returns at most 50", () => {
    const many = Array.from({ length: 80 }, (_, i) => ({ id: String(i), display_name: `אבי ${i}`, role: "instructor", status: "active", email: `a${i}@x.org` })) as Parameters<typeof matchStaff>[0];
    assert.equal(matchStaff(many, "אבי").length, 50);
  });
});
