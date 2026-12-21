import assert from "node:assert/strict";
import { describe, it } from "node:test";
import sharp from "sharp";
import { removeLogoBackground } from "../lib/logos/remove-background";

async function alphaAt(png: Buffer, x: number, y: number): Promise<number> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return data[(y * info.width + x) * 4 + 3];
}

/** White canvas 200x200, a dark square 60..140 with a white square hole inside it. */
async function logoOnWhite(): Promise<Buffer> {
  const hole = await sharp({ create: { width: 20, height: 20, channels: 3, background: "#ffffff" } }).png().toBuffer();
  const square = await sharp({ create: { width: 80, height: 80, channels: 3, background: "#123456" } })
    .composite([{ input: hole, left: 30, top: 30 }])
    .png()
    .toBuffer();
  return sharp({ create: { width: 200, height: 200, channels: 3, background: "#ffffff" } })
    .composite([{ input: square, left: 60, top: 60 }])
    .png()
    .toBuffer();
}

describe("logo background removal", () => {
  it("clears the plain surround, trims, and keeps white inside the logo", async () => {
    const out = await removeLogoBackground(await logoOnWhite());
    const meta = await sharp(out).metadata();
    assert.equal(meta.hasAlpha, true);
    assert.ok((meta.width ?? 0) <= 82 && (meta.height ?? 0) <= 82, "trimmed to the logo");
    assert.equal(await alphaAt(out, 1, 1), 255); // logo body is solid
    const w = meta.width ?? 0;
    assert.equal(await alphaAt(out, Math.floor(w / 2), Math.floor(w / 2)), 255); // the inner white stays
  });

  it("also clears a small enclosed pocket (inside a letter) but keeps white inside a solid badge", async () => {
    const white = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: "#ffffff" } }).png().toBuffer();
    const ink = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: "#123456" } }).png().toBuffer();
    // thin ring (a letter) with a small hole, on a large white canvas
    const ring = await sharp(await ink(30, 30)).composite([{ input: await white(12, 12), left: 9, top: 9 }]).png().toBuffer();
    const letter = await sharp({ create: { width: 200, height: 200, channels: 3, background: "#ffffff" } })
      .composite([{ input: ring, left: 80, top: 80 }])
      .png()
      .toBuffer();
    const out1 = await removeLogoBackground(letter);
    const m1 = await sharp(out1).metadata();
    assert.equal(await alphaAt(out1, Math.floor((m1.width ?? 0) / 2), Math.floor((m1.height ?? 0) / 2)), 0);

    // big solid badge with a small white mark inside: the mark is content and stays
    const badge = await sharp(await ink(150, 150)).composite([{ input: await white(10, 10), left: 70, top: 70 }]).png().toBuffer();
    const onWhite = await sharp({ create: { width: 200, height: 200, channels: 3, background: "#ffffff" } })
      .composite([{ input: badge, left: 25, top: 25 }])
      .png()
      .toBuffer();
    const out2 = await removeLogoBackground(onWhite);
    const m2 = await sharp(out2).metadata();
    assert.equal(await alphaAt(out2, Math.floor((m2.width ?? 0) / 2), Math.floor((m2.height ?? 0) / 2)), 255);
  });

  it("leaves a logo that is already transparent as it is", async () => {
    const png = await sharp({ create: { width: 50, height: 50, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .png()
      .toBuffer();
    const out = await removeLogoBackground(png);
    assert.deepEqual(out, png);
  });

  it("leaves a busy background (corners differ) as it is", async () => {
    const png = await sharp({ create: { width: 40, height: 40, channels: 3, background: "#ffffff" } })
      .composite([{ input: await sharp({ create: { width: 10, height: 10, channels: 3, background: "#000000" } }).png().toBuffer(), left: 0, top: 0 }])
      .png()
      .toBuffer();
    const out = await removeLogoBackground(png);
    assert.deepEqual(out, png);
  });
});
