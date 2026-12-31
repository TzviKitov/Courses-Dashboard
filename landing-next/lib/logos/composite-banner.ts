import sharp, { type OverlayOptions } from "sharp";
import { LOGOS_PER_ROW, logoRowFraction } from "@/lib/logos/reserved-bands";

export const MAX_LOGOS = 15;

type Rect = { left: number; top: number; width: number; height: number };

/**
 * Overlay actual logo images onto a generated banner.
 * Gemini often draws labeled placeholder boxes instead of using reference
 * images; compositing after generation keeps the real marks.
 *
 * Placement: all logos on a small light chip (first logo is the municipality),
 * always in the top-left corner.
 */
type Placed = { buf: Buffer; dx: number; dy: number };
type Layout = { items: Placed[]; width: number; height: number };

/**
 * Lay the logos out in rows inside a chip. `widthFrac` limits the chip width and
 * `perRowMax` the logos per row; more logos means more rows and smaller marks.
 */
async function layoutLogos(
  logos: Uint8Array[],
  bannerW: number,
  bannerH: number,
  widthFrac: number,
  perRowMax: number,
  pad: number,
  scale = 1
): Promise<Layout | null> {
  const chipPad = Math.max(6, Math.round(pad * 0.45));
  const gap = Math.max(8, Math.round(pad * 0.7));
  const rows = Math.ceil(logos.length / perRowMax);
  const perRow = Math.ceil(logos.length / rows);
  const maxH = Math.max(
    24,
    Math.round(bannerH * logoRowFraction(rows) * scale)
  );
  const rowBudget = bannerW * widthFrac - chipPad * 2 - gap * (perRow - 1);
  const maxW = Math.max(24, Math.round(Math.min(bannerW * 0.2 * scale, rowBudget / perRow)));

  const prepared: { buf: Buffer; width: number; height: number }[] = [];
  for (const raw of logos) {
    try {
      const resized = await sharp(Buffer.from(raw), { density: 180 })
        .ensureAlpha()
        .resize({ width: maxW, height: maxH, fit: "inside" })
        .png()
        .toBuffer({ resolveWithObject: true });
      prepared.push({
        buf: resized.data,
        width: resized.info.width,
        height: resized.info.height,
      });
    } catch (error) {
      console.warn("Skipping logo that could not be composited:", error);
    }
  }
  if (prepared.length === 0) return null;

  const items: Placed[] = [];
  let y = chipPad;
  let widest = 0;
  for (let r = 0; r * perRow < prepared.length; r++) {
    const row = prepared.slice(r * perRow, (r + 1) * perRow);
    const rowH = Math.max(...row.map((l) => l.height));
    let x = chipPad;
    for (const logo of row) {
      items.push({ buf: logo.buf, dx: x, dy: Math.round(y + (rowH - logo.height) / 2) });
      x += logo.width + gap;
    }
    widest = Math.max(widest, x - gap + chipPad);
    y += rowH + gap;
  }
  return { items, width: Math.round(widest), height: Math.round(y - gap + chipPad) };
}

/**
 * The strip behind the logos: light, translucent and feathered so it blends into
 * the image instead of sitting on it like a box. The SVG is larger than the strip
 * by `feather` on every side to leave room for the soft edge.
 */
function chipSvg(w: number, h: number, feather: number): Buffer {
  const radius = Math.round(Math.min(h * 0.3, 26));
  const blur = Math.max(2, Math.round(feather * 0.55));
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w + feather * 2}" height="${h + feather * 2}">` +
      `<defs><filter id="f" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="${blur}"/></filter></defs>` +
      `<rect x="${feather}" y="${feather}" width="${w}" height="${h}" rx="${radius}" fill="#FFF8E6" fill-opacity="0.8" filter="url(#f)"/></svg>`
  );
}

export async function compositeLogosOntoBanner(
  bannerBytes: Uint8Array,
  logoBuffers: Uint8Array[],
  /** People boxes as fractions of the image: the chip shrinks if it would sit on a head. */
  people: { x: number; y: number; w: number; h: number }[] = []
): Promise<Uint8Array> {
  const logos = logoBuffers.filter((buf) => buf.length > 0).slice(0, MAX_LOGOS);
  if (logos.length === 0) return bannerBytes;

  const meta = await sharp(Buffer.from(bannerBytes)).metadata();
  const bannerW = meta.width;
  const bannerH = meta.height;
  if (!bannerW || !bannerH) return bannerBytes;

  const pad = Math.max(10, Math.round(Math.min(bannerW, bannerH) * 0.02));
  let layout = await layoutLogos(logos, bannerW, bannerH, 0.92, LOGOS_PER_ROW, pad);
  if (!layout) return bannerBytes;
  const headOverChip = (l: Layout) =>
    people.some((p) => {
      const head = { x: p.x * bannerW, y: p.y * bannerH, w: p.w * bannerW, h: p.h * bannerH * 0.3 };
      return head.x < pad + l.width && head.x + head.w > pad && head.y < pad + l.height && head.y + head.h > pad;
    });
  if (headOverChip(layout)) {
    console.warn("A head is under the logo chip; shrinking the logos");
    layout = (await layoutLogos(logos, bannerW, bannerH, 0.92, LOGOS_PER_ROW, pad, 0.7)) ?? layout;
  }
  // Agreed rule: logos always sit in the top-left corner. The scene prompt and the
  // headline both keep that corner free, so there is no other corner to fall back to.
  const placed = layout;
  const spot: Rect = { left: pad, top: pad, width: placed.width, height: placed.height };
  const base = Buffer.from(bannerBytes);

  // Soft edge room around the strip; never larger than the gap to the banner edge.
  const feather = Math.max(
    0,
    Math.min(Math.round(pad * 0.6), spot.left, spot.top, Math.round(pad * 0.6))
  );

  const overlays: OverlayOptions[] = [
    {
      input: chipSvg(placed.width, placed.height, feather),
      left: spot.left - feather,
      top: spot.top - feather,
    },
    ...placed.items.map((item) => ({
      input: item.buf,
      left: Math.round(spot.left + item.dx),
      top: Math.round(spot.top + item.dy),
    })),
  ];

  const out = await sharp(base)
    .composite(overlays)
    .png()
    .toBuffer();
  return new Uint8Array(out);
}
