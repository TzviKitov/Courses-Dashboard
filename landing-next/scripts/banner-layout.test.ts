import assert from "node:assert/strict";
import { describe, it } from "node:test";
import sharp from "sharp";
import {
  drawHeadline,
  drawHeadlineReport,
  drawHeadlineSafe,
  fitLines,
  minSubtitleSize,
  minTitleSize,
  textLayoutFor,
  truncateToLines,
} from "../lib/banner/headline";
import { compositeLogosOntoBanner } from "../lib/logos/composite-banner";
import { topZonePercent } from "../lib/logos/reserved-bands";

/**
 * Regression tests for the rules agreed for the flyer text stage:
 * - the headline is always centred, on a transparent box, never over a head
 * - the text is never shrunk below a readable size (it is shortened instead)
 * - the logos are always in the top-left corner
 * - a failing text step never loses the banner
 */

const W = 1376;
const H = 768;

async function scene() {
  return sharp({ create: { width: W, height: H, channels: 3, background: { r: 90, g: 110, b: 130 } } })
    .png()
    .toBuffer();
}

/** Bounding box of the pixels that differ between two images. */
async function changedBox(before: Buffer, after: Uint8Array, region?: { x: number; y: number; w: number; h: number }) {
  const a = await sharp(before).removeAlpha().raw().toBuffer();
  const b = await sharp(Buffer.from(after)).removeAlpha().raw().toBuffer();
  let x0 = W, x1 = -1, y0 = H, y1 = -1, count = 0;
  const rx0 = region?.x ?? 0;
  const ry0 = region?.y ?? 0;
  const rx1 = region ? region.x + region.w : W;
  const ry1 = region ? region.y + region.h : H;
  for (let y = ry0; y < ry1; y++) {
    for (let x = rx0; x < rx1; x++) {
      const i = (y * W + x) * 3;
      if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 12) {
        count++;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return { x0, x1, y0, y1, count };
}

describe("headline: centred, on a box, never over a head", () => {
  it("is centred and clear of the head even when a person stands right under it", async () => {
    const before = await scene();
    // A person whose head starts at 20% of the height, in the middle of the image.
    const person = { x: 0.4, y: 0.2, w: 0.2, h: 0.5 };
    const out = await drawHeadline(
      new Uint8Array(before),
      { title: "טבע טרפיה 2", subtitle: "מרחב בטוח בטבע" },
      { logoCount: 2, hasDetailsLine: true, composition: "pyramid" },
      [person]
    );
    const box = await changedBox(before, out);
    assert.ok(box.x1 > box.x0, "something was drawn");
    const centre = (box.x0 + box.x1) / 2;
    assert.ok(Math.abs(centre - W / 2) <= W * 0.02, `centred, centre=${centre}`);
    const topZone = (H * topZonePercent(2)) / 100;
    assert.ok(box.y0 >= topZone, `below the logo zone, top=${box.y0}`);
    // The head area is the top 30% of the person box: nothing may be drawn on it.
    const head = {
      x: Math.round(person.x * W),
      y: Math.round(person.y * H),
      w: Math.round(person.w * W),
      h: Math.round(person.h * H * 0.3),
    };
    const onHead = await changedBox(before, out, head);
    assert.equal(onHead.count, 0, "no pixel changed on the head");
  });

  it("is centred with no people, and the box is always drawn", async () => {
    const before = await scene();
    const out = await drawHeadline(
      new Uint8Array(before),
      { title: "קורס צילום" },
      { logoCount: 0, hasDetailsLine: false },
      []
    );
    const box = await changedBox(before, out);
    const centre = (box.x0 + box.x1) / 2;
    assert.ok(Math.abs(centre - W / 2) <= W * 0.02, `centred, centre=${centre}`);
    // The box is wider than the bare text: a transparent panel changes a large flat area.
    assert.ok(box.count > (box.x1 - box.x0) * (box.y1 - box.y0) * 0.5, "a box sits behind the text");
  });

  it("puts the hero headline in the vertical middle of the picture", async () => {
    const before = await scene();
    const out = await drawHeadline(
      new Uint8Array(before),
      { title: "מועדון קריאה לנוער", subtitle: "ספרים, שיחות וקפה" },
      { logoCount: 3, hasDetailsLine: true, composition: "hero_center" },
      []
    );
    const box = await changedBox(before, out);
    const middle = (box.y0 + box.y1) / 2;
    assert.ok(Math.abs(middle - H / 2) <= H * 0.08, `vertical middle, got ${middle}`);
    assert.ok(Math.abs((box.x0 + box.x1) / 2 - W / 2) <= W * 0.02, "centred");
  });

  it("keeps the same size and never throws for every composition with a very long text", async () => {
    const before = await scene();
    const title = "קורס הכשרה מקיף ומעמיק למדריכים ולמדריכות בתחומי הנוער והקהילה בירושלים ובסביבתה";
    const subtitle = "כלים מעשיים, ליווי אישי, התנסות בשטח ועבודה בקבוצות קטנות לאורך כל השנה כולה";
    for (const composition of ["pyramid", "hero_center", "modular_grid"]) {
      const out = await drawHeadline(
        new Uint8Array(before),
        { title, subtitle },
        { logoCount: 3, hasDetailsLine: true, composition },
        [{ x: 0.3, y: 0.15, w: 0.4, h: 0.6 }]
      );
      const meta = await sharp(Buffer.from(out)).metadata();
      assert.equal(meta.width, W, composition);
      assert.equal(meta.height, H, composition);
    }
  });

  it("reports when the picture left no clean place for the text, so a new scene can be asked for", async () => {
    const before = await scene();
    // A grid that fills the whole frame: people from the top edge to the bottom.
    const fullGrid = [0, 1, 2].flatMap((c) => [0, 1].map((r) => ({ x: c / 3, y: 0.14 + r * 0.43, w: 0.33, h: 0.42 })));
    const crowded = await drawHeadlineReport(
      new Uint8Array(before),
      { title: "בית ספר לחיים", subtitle: "מיומנויות לחיים לבני נוער" },
      { logoCount: 5, hasDetailsLine: true, composition: "modular_grid" },
      fullGrid
    );
    assert.equal(crowded.clean, false, "a full-frame grid leaves no clean place");
    const empty = await drawHeadlineReport(
      new Uint8Array(before),
      { title: "בית ספר לחיים", subtitle: "מיומנויות לחיים לבני נוער" },
      { logoCount: 5, hasDetailsLine: true, composition: "modular_grid" },
      [{ x: 0.1, y: 0.5, w: 0.8, h: 0.4 }]
    );
    assert.equal(empty.clean, true, "tiles in the lower half leave the wall for the text");
  });

  it("returns the scene untouched instead of throwing when the text step fails", async () => {
    const garbage = new Uint8Array([1, 2, 3, 4]);
    const out = await drawHeadlineSafe(garbage, { title: "כותרת" }, { logoCount: 0, hasDetailsLine: false }, []);
    assert.deepEqual(Array.from(out), [1, 2, 3, 4]);
  });
});

describe("text fitting: readable, shortened at a word boundary", () => {
  // 0.5 em per character: simple, predictable measure.
  const measureAt = (size: number) => (s: string) => s.length * size * 0.5;

  it("never goes below the minimum size and shortens the text instead", () => {
    const long = "מילה ".repeat(60).trim();
    const fit = fitLines(long, measureAt, 80, minTitleSize(H), 900, 2);
    assert.ok(fit.size >= minTitleSize(H), `size ${fit.size}`);
    assert.ok(fit.truncated);
    assert.ok(fit.lines.length <= 2);
    assert.ok(fit.lines[fit.lines.length - 1].endsWith("…"));
    assert.ok(fit.lines.every((l) => measureAt(fit.size)(l) <= 900), "every line fits");
  });

  it("keeps a short text whole at the start size", () => {
    const fit = fitLines("כותרת קצרה", measureAt, 80, minTitleSize(H), 900, 2);
    assert.equal(fit.size, 80);
    assert.equal(fit.truncated, false);
  });

  it("cuts at a word, never in the middle of one", () => {
    const text = "אחת שתיים שלוש ארבע חמש שש שבע שמונה תשע עשר";
    const lines = truncateToLines(text, measureAt(40), 300, 2);
    const words = new Set(text.split(" "));
    for (const w of lines.join(" ").replace("…", "").trim().split(" ")) {
      assert.ok(words.has(w), `"${w}" is a whole word`);
    }
    assert.ok(lines.length <= 2);
  });

  it("gives the modular grid more room than the pyramid", () => {
    const pyramid = textLayoutFor("pyramid");
    const grid = textLayoutFor("modular_grid");
    assert.ok(grid.titleLines > pyramid.titleLines);
    assert.ok(grid.bandLimits[0] > pyramid.bandLimits[0]);
    assert.ok(minSubtitleSize(H) < minTitleSize(H));
  });
});

describe("logos: always top-left", () => {
  async function logo(color: { r: number; g: number; b: number }) {
    return new Uint8Array(
      await sharp({ create: { width: 300, height: 120, channels: 4, background: { ...color, alpha: 1 } } })
        .png()
        .toBuffer()
    );
  }

  it("sits in the top-left corner even when that corner is busy", async () => {
    // A busy checkerboard in the top-left corner used to push the logos to another corner.
    const busy = await sharp({ create: { width: W, height: H, channels: 3, background: { r: 90, g: 110, b: 130 } } })
      .composite([
        {
          input: await sharp({ create: { width: 400, height: 120, channels: 3, background: { r: 255, g: 255, b: 255 } } })
            .png()
            .toBuffer(),
          left: 0,
          top: 0,
        },
      ])
      .png()
      .toBuffer();
    const out = await compositeLogosOntoBanner(new Uint8Array(busy), [await logo({ r: 200, g: 30, b: 30 }), await logo({ r: 30, g: 30, b: 200 })]);
    const box = await changedBox(busy, out);
    assert.ok(box.x1 > box.x0, "logos were drawn");
    assert.ok(box.x1 < W * 0.5, `in the left half, right edge=${box.x1}`);
    assert.ok(box.y1 < H * 0.25, `near the top, bottom=${box.y1}`);
  });

  it("shrinks when a head would be under the logos", async () => {
    const before = await scene();
    const logos = [await logo({ r: 200, g: 30, b: 30 }), await logo({ r: 30, g: 30, b: 200 })];
    const plain = await compositeLogosOntoBanner(new Uint8Array(before), logos);
    const withHead = await compositeLogosOntoBanner(new Uint8Array(before), logos, [{ x: 0.01, y: 0.0, w: 0.2, h: 0.4 }]);
    const a = await changedBox(before, plain);
    const b = await changedBox(before, withHead);
    assert.ok(b.x1 - b.x0 < a.x1 - a.x0, "chip is smaller when a head is under it");
  });
});
