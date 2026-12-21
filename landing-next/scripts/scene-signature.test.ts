import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { defaultCourseData } from "../types/course";
import { canReuseScene, sceneSignature } from "../lib/course/scene-signature";

const prefs = () => structuredClone(defaultCourseData.design_preferences);

describe("reusing the saved scene", () => {
  it("reuses it when only things drawn on top could have changed", () => {
    const p = prefs();
    const assets = { background_url: "https://x/tmp/a/hero.webp", scene_sig: sceneSignature(p) };
    assert.equal(canReuseScene(p, assets), true);
  });

  it("does not reuse it after a design choice that shapes the picture changes", () => {
    const p = prefs();
    const assets = { background_url: "https://x/tmp/a/hero.webp", scene_sig: sceneSignature(p) };
    p.visual_styles = ["animation"];
    assert.equal(canReuseScene(p, assets), false);
    const q = prefs();
    q.free_brief = "something else";
    assert.equal(canReuseScene(q, assets), false);
  });

  it("never reuses without a scene, for an uploaded flyer, or for free creation", () => {
    const p = prefs();
    assert.equal(canReuseScene(p, { scene_sig: sceneSignature(p) }), false);
    const up = prefs();
    up.source = "upload";
    assert.equal(canReuseScene(up, { background_url: "u", scene_sig: sceneSignature(up) }), false);
    const free = prefs();
    free.compositions = ["free"];
    assert.equal(canReuseScene(free, { background_url: "u", scene_sig: sceneSignature(free) }), false);
  });
});
