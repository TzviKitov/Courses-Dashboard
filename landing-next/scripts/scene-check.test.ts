import assert from "node:assert/strict";
import { describe, it } from "node:test";
import sharp from "sharp";
import { bannerIsOnScene } from "../lib/banner/scene-check";

const W = 320;
const H = 180;

/** A scene with some structure (diagonal gradient). */
async function scene(shift = 0): Promise<Buffer> {
  const raw = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const v = (((x + y * 2 + shift) % 256) * 0.8) | 0;
      const o = (y * W + x) * 3;
      raw[o] = v;
      raw[o + 1] = 255 - v;
      raw[o + 2] = (v * 3) % 255;
    }
  }
  return sharp(raw, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
}

describe("bannerIsOnScene", () => {
  it("true for a banner that is the scene plus a headline block and a logo", async () => {
    const s = await scene();
    const block = await sharp({ create: { width: 120, height: 40, channels: 3, background: "#101010" } }).png().toBuffer();
    const logo = await sharp({ create: { width: 40, height: 20, channels: 3, background: "#ffffff" } }).png().toBuffer();
    const banner = await sharp(s).composite([{ input: block, left: 100, top: 20 }, { input: logo, left: 8, top: 6 }]).png().toBuffer();
    assert.equal(await bannerIsOnScene(banner, s), true);
  });

  it("false for two identical images (an uploaded flyer used twice)", async () => {
    const s = await scene();
    assert.equal(await bannerIsOnScene(s, s), false);
  });

  it("false for two unrelated pictures", async () => {
    const a = await scene(0);
    const b = await sharp({ create: { width: W, height: H, channels: 3, background: "#20a040" } }).png().toBuffer();
    assert.equal(await bannerIsOnScene(a, b), false);
  });
});
