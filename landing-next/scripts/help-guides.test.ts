import test from "node:test";
import assert from "node:assert/strict";
import { ADMIN_VIDEO, GUIDE_VIDEO } from "../lib/help/guides";

for (const v of [GUIDE_VIDEO, ADMIN_VIDEO]) {
  test(`${v.id} walkthrough is complete and clean`, () => {
    assert.ok(v.steps.length >= 5);
    for (const s of v.steps) {
      assert.ok(s.title && s.text && s.where && s.focus && s.rows.length > 0);
      assert.ok(!/[—–]/.test(s.title + s.text + s.rows.join("")), "no long dashes");
      assert.ok(!/@(?!example\.com)\S+\.\S+/.test(s.rows.join(" ")), "demo emails only");
    }
  });
}
