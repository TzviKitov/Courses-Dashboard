import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanFocus, dragFocus, focusStyle } from "../lib/landing/focus";

test("a stored position is clamped, and the centre is not stored", () => {
  assert.equal(cleanFocus({ x: 50, y: 50, zoom: 1 }), undefined);
  assert.equal(cleanFocus("50%"), undefined);
  assert.deepEqual(cleanFocus({ x: -5, y: 180, zoom: 9 }), { x: 0, y: 100, zoom: 2.5 });
  assert.equal(focusStyle(undefined), undefined);
  assert.deepEqual(focusStyle({ x: 20, y: 30, zoom: 2 }), { objectPosition: "20% 30%", transform: "scale(2)", transformOrigin: "20% 30%" });
});

test("dragging moves only where the picture is bigger than the box", () => {
  const box = { width: 300, height: 100 };
  // a tall picture: nothing to move sideways, 400px to move up and down
  const tall = { width: 600, height: 1000 };
  assert.deepEqual(dragFocus({ x: 50, y: 50, zoom: 1 }, 80, 40, box, tall), { x: 50, y: 40, zoom: 1 });
  assert.equal(dragFocus({ x: 50, y: 50, zoom: 1 }, 0, 9999, box, tall).y, 0);
  assert.equal(dragFocus({ x: 50, y: 50, zoom: 2 }, 30, 0, box, tall).x, 40);
});
