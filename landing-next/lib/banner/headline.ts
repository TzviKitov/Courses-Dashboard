import sharp, { type OverlayOptions } from "sharp";
import { loadCanvas } from "../logos/details-line";
import { ensureBannerFont } from "./fonts";
import { bottomZonePercent, topZonePercent } from "../logos/reserved-bands";

/**
 * The headline and subtitle are drawn here, not by the image model. The model
 * garbled Hebrew, repeated the headline, drew solid panels behind it and put it
 * over people's heads. Here we choose where the text goes: the calmest area that
 * holds no skin tones, never inside the zones used by the logo strip and the
 * details line.
 */

export type Align = "center" | "right" | "left";

/** Greedy word wrap. `measure` returns the width of a string in pixels. */
export function wrapWords(
  text: string,
  measure: (s: string) => number,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** A scene downscaled for analysis: luminance, skin mask and strong-edge mask. */
export interface SceneAnalysis {
  w: number;
  h: number;
  /** analysis width / full-size width */
  scale: number;
  lum: Uint8Array;
  skin: Uint8Array;
  edge: Uint8Array;
}

const EDGE_STRONG = 48;

export function analyzeRaw(
  rgb: Uint8Array,
  w: number,
  h: number,
  scale: number
): SceneAnalysis {
  const lum = new Uint8Array(w * h);
  const skin = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = rgb[i * 3];
    const g = rgb[i * 3 + 1];
    const b = rgb[i * 3 + 2];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    lum[i] = y;
    const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    skin[i] = y > 45 && cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173 ? 1 : 0;
  }
  const edge = new Uint8Array(w * h);
  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      const i = y * w + x;
      const g = Math.abs(lum[i] - lum[i + 1]) + Math.abs(lum[i] - lum[i + w]);
      edge[i] = g > EDGE_STRONG ? 1 : 0;
    }
  }
  return { w, h, scale, lum, skin, edge };
}

export async function analyzeScene(bytes: Uint8Array, width = 480): Promise<SceneAnalysis | null> {
  const meta = await sharp(Buffer.from(bytes)).metadata();
  if (!meta.width || !meta.height) return null;
  const scale = width / meta.width;
  const h = Math.max(1, Math.round(meta.height * scale));
  const { data } = await sharp(Buffer.from(bytes))
    .removeAlpha()
    .resize(width, h, { fit: "fill" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return analyzeRaw(new Uint8Array(data), width, h, scale);
}

export interface RegionStats {
  edge: number;
  skin: number;
  meanLum: number;
  lumSpread: number;
}

/** Statistics of a rectangle given in full-size pixels. */
export function regionStats(
  a: SceneAnalysis,
  rect: { x: number; y: number; w: number; h: number }
): RegionStats {
  const x0 = Math.max(0, Math.floor(rect.x * a.scale));
  const y0 = Math.max(0, Math.floor(rect.y * a.scale));
  const x1 = Math.min(a.w - 1, Math.ceil((rect.x + rect.w) * a.scale));
  const y1 = Math.min(a.h - 1, Math.ceil((rect.y + rect.h) * a.scale));
  let n = 0;
  let edge = 0;
  let skin = 0;
  let sum = 0;
  let sumSq = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = y * a.w + x;
      n++;
      edge += a.edge[i];
      skin += a.skin[i];
      sum += a.lum[i];
      sumSq += a.lum[i] * a.lum[i];
    }
  }
  if (n === 0) return { edge: 0, skin: 0, meanLum: 128, lumSpread: 0 };
  const mean = sum / n;
  return {
    edge: edge / n,
    skin: skin / n,
    meanLum: mean,
    lumSpread: Math.sqrt(Math.max(0, sumSq / n - mean * mean)),
  };
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Share of `rect` covered by the obstacles (sum of overlaps, capped at 1). */
export function overlapFraction(rect: Rect, obstacles: Rect[]): number {
  const area = rect.w * rect.h;
  if (area <= 0) return 0;
  let covered = 0;
  for (const o of obstacles) {
    const w = Math.min(rect.x + rect.w, o.x + o.w) - Math.max(rect.x, o.x);
    const h = Math.min(rect.y + rect.h, o.y + o.h) - Math.max(rect.y, o.y);
    if (w > 0 && h > 0) covered += w * h;
  }
  return Math.min(1, covered / area);
}

export interface Placement {
  x: number;
  y: number;
  align: Align;
  stats: RegionStats;
  /** Share of the text block over people's heads (critical), 0 when clear. */
  overlap: number;
  /** Share of the text block over the rest of the bodies (allowed, with a stronger box). */
  bodyOverlap: number;
}

/** The top part of a person's box is the head and neck. */
const HEAD_SHARE = 0.3;

/** Split people (pixels) into head areas and body areas. */
export function splitPeople(people: Rect[]): { heads: Rect[]; bodies: Rect[] } {
  return {
    heads: people.map((p) => ({ x: p.x, y: p.y, w: p.w, h: p.h * HEAD_SHARE })),
    bodies: people.map((p) => ({ x: p.x, y: p.y + p.h * HEAD_SHARE, w: p.w, h: p.h * (1 - HEAD_SHARE) })),
  };
}

/**
 * Pick the position of a text block (full-size pixels). The block stays between the
 * top zone and the bottom zone. Heads are never covered if there is any way around
 * them; bodies can be covered at a lower cost (a stronger box is drawn behind the
 * text then); calm areas and upper positions are preferred, skin tones avoided.
 */
export function pickPlacement(
  a: SceneAnalysis,
  imageW: number,
  imageH: number,
  block: { w: number; h: number },
  zones: { topPct: number; bottomPct: number },
  /** People (full-size pixels): heads cost far more than anything else, bodies less. */
  people: Rect[] = []
): Placement {
  const { heads, bodies } = splitPeople(people);
  const margin = Math.round(imageW * 0.04);
  const yMin = Math.max(Math.round(imageH * 0.02), Math.round((imageH * zones.topPct) / 100) + Math.round(imageH * 0.01));
  const yMax = Math.max(
    yMin,
    Math.round(imageH * (1 - zones.bottomPct / 100)) - block.h - Math.round(imageH * 0.01)
  );
  const step = Math.max(2, Math.round(imageH * 0.01));
  const left = margin;
  const right = imageW - margin;
  // Agreed rule: the headline and subtitle are always centred, never stuck to a side.
  const aligns: { align: Align; x: number; prior: number }[] = [
    { align: "center", x: Math.round((left + right - block.w) / 2), prior: 0 },
  ];
  let best: Placement | null = null;
  let bestCost = Infinity;
  for (const c of aligns) {
    for (let y = yMin; y <= yMax; y += step) {
      const rect = { x: c.x, y, w: block.w, h: block.h };
      const stats = regionStats(a, rect);
      const overlap = overlapFraction(rect, heads);
      const bodyOverlap = overlapFraction(rect, bodies);
      const cost =
        overlap * 12 + bodyOverlap * 0.9 + stats.edge * 0.5 + stats.skin * 5 + (y / imageH) * 0.2 + c.prior;
      if (cost < bestCost) {
        bestCost = cost;
        best = { x: c.x, y, align: c.align, stats, overlap, bodyOverlap };
      }
    }
  }
  return (
    best ?? {
      x: margin,
      y: yMin,
      align: "center",
      stats: regionStats(a, { x: margin, y: yMin, w: block.w, h: block.h }),
      overlap: 0,
      bodyOverlap: 0,
    }
  );
}

function scrimSvg(
  w: number,
  h: number,
  feather: number,
  color: string,
  opacity: number,
  radius = Math.round(Math.min(h * 0.35, 40))
): Buffer {
  const blur = Math.max(1.5, feather * 0.6);
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w + feather * 2}" height="${h + feather * 2}">` +
      `<defs><filter id="f" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="${blur}"/></filter></defs>` +
      `<rect x="${feather}" y="${feather}" width="${w}" height="${h}" rx="${radius}" fill="${color}" fill-opacity="${opacity}" filter="url(#f)"/></svg>`
  );
}

/**
 * How much of the text box may sit over bodies and still count as a clean place. Only faces are
 * strict: the text sits on its own dark box, so torsos behind it are fine. (0.3 asked for a new
 * scene far too often.)
 */
const BODY_OVERLAP_OK = 0.6;

/** Warm accent used for the frame around the headline (the one human colour on the banner). */
const ACCENT = "#E8894A";

export interface HeadlineText {
  title: string;
  subtitle?: string;
  /** The banner font chosen in the create form (id from constants/fonts). */
  fontId?: string;
}

/**
 * How much room the text gets for each composition. The pyramid (default) and the hero
 * composition keep the text short and compact; the modular grid is for texts with a lot
 * of words, so it gets a taller band and more lines.
 */
export interface TextLayout {
  /** Lowest edge of the text band, as a share of the image height (tried from the largest). */
  bandLimits: number[];
  titleLines: number;
  subtitleLines: number;
  /** Widest line, as a share of the image width. */
  maxWidth: number;
}

const TEXT_LAYOUTS: Record<string, TextLayout> = {
  pyramid: { bandLimits: [0.36, 0.32, 0.28], titleLines: 2, subtitleLines: 2, maxWidth: 0.84 },
  hero_center: { bandLimits: [0.32, 0.29, 0.26], titleLines: 2, subtitleLines: 1, maxWidth: 0.8 },
  modular_grid: { bandLimits: [0.46, 0.42, 0.38], titleLines: 3, subtitleLines: 3, maxWidth: 0.88 },
};

export function textLayoutFor(composition?: string): TextLayout {
  return TEXT_LAYOUTS[composition ?? ""] ?? TEXT_LAYOUTS.pyramid;
}

/** Smallest sizes a person can still read on the flyer; the text is cut, never shrunk below these. */
export function minTitleSize(imageH: number): number {
  return Math.max(28, Math.round(imageH * 0.05));
}
export function minSubtitleSize(imageH: number): number {
  return Math.max(20, Math.round(imageH * 0.032));
}

/** Shorten at a word boundary so that it fits `maxLines` lines, ending with an ellipsis. */
export function truncateToLines(
  text: string,
  measure: (s: string) => number,
  maxWidth: number,
  maxLines: number
): string[] {
  const lines = wrapWords(text, measure, maxWidth);
  if (lines.length <= maxLines && lines.every((l) => measure(l) <= maxWidth)) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[kept.length - 1] ?? "";
  const words = last.split(" ");
  // Drop words (then letters, for one very long word) until the line plus the ellipsis fits.
  while (words.length > 1 && measure(`${words.join(" ")}…`) > maxWidth) words.pop();
  last = words.join(" ");
  while (last.length > 1 && measure(`${last}…`) > maxWidth) last = last.slice(0, -1);
  kept[kept.length - 1] = `${last}…`;
  return kept;
}

/**
 * Largest size (between `minSize` and `startSize`) at which the text fits in `maxLines`
 * lines. Below the minimum readable size the text is shortened instead of shrunk further.
 */
export function fitLines(
  text: string,
  measureAt: (size: number) => (s: string) => number,
  startSize: number,
  minSize: number,
  maxWidth: number,
  maxLines: number
): { size: number; lines: string[]; truncated: boolean } {
  let size = Math.max(startSize, minSize);
  const fits = (lines: string[], s: number) =>
    lines.length <= maxLines && lines.every((l) => measureAt(s)(l) <= maxWidth);
  let lines = wrapWords(text, measureAt(size), maxWidth);
  while (size > minSize && !fits(lines, size)) {
    size = Math.max(minSize, size - 2);
    lines = wrapWords(text, measureAt(size), maxWidth);
  }
  if (fits(lines, size)) return { size, lines, truncated: false };
  return { size, lines: truncateToLines(text, measureAt(size), maxWidth, maxLines), truncated: true };
}

/**
 * Draw the headline and subtitle on a text-free scene. `logoCount` and
 * `hasDetailsLine` size the zones the text must stay out of; `composition` decides how
 * much room the text gets.
 *
 * Rules (agreed with the product owner): the text is always centred, always on a
 * transparent dark box, never over a head, and never smaller than a readable size.
 */
/** Result of drawing the headline: `skin` is the share of skin-tone pixels under the text. */
export interface HeadlineReport {
  bytes: Uint8Array;
  clean: boolean;
  skin: number;
}

async function renderHeadline(
  bannerBytes: Uint8Array,
  text: HeadlineText,
  zones: { logoCount: number; hasDetailsLine: boolean; composition?: string },
  people: Rect[] = []
): Promise<HeadlineReport> {
  const canvasMod = await loadCanvas();
  const title = text.title.trim();
  if (!title || !canvasMod) return { bytes: bannerBytes, clean: true, skin: 0 };
  const subtitle = text.subtitle && text.subtitle.trim() !== title ? text.subtitle.trim() : "";

  const meta = await sharp(Buffer.from(bannerBytes)).metadata();
  const W = meta.width;
  const H = meta.height;
  if (!W || !H) return { bytes: bannerBytes, clean: true, skin: 0 };

  const { createCanvas } = canvasMod;
  const font = await ensureBannerFont(text.fontId);
  const probe = createCanvas(10, 10).getContext("2d");
  const measureAt = (size: number) => (s: string) => {
    probe.font = `${font.weight} ${size}px ${font.stack}`;
    return probe.measureText(s).width;
  };
  const cfg = textLayoutFor(zones.composition);
  const MIN_TITLE = minTitleSize(H);
  const MIN_SUB = minSubtitleSize(H);
  const maxW = W * cfg.maxWidth;
  let maxBlockH = H * 0.26;
  // People padded a little, in pixels.
  const pad2 = Math.round(Math.min(W, H) * 0.015);
  const padded: Rect[] = people.map((p) => ({
    x: p.x * W - pad2,
    y: p.y * H - pad2,
    w: p.w * W + pad2 * 2,
    h: p.h * H + pad2 * 2,
  }));

  const layoutAt = (titleStart: number, withSubtitle = true) => {
    const titleFit = fitLines(title, measureAt, titleStart, MIN_TITLE, maxW, cfg.titleLines);
    const subSize = Math.max(MIN_SUB, Math.round(titleFit.size * 0.52));
    const subFit =
      subtitle && withSubtitle
        ? fitLines(subtitle, measureAt, subSize, MIN_SUB, maxW, cfg.subtitleLines)
        : null;
    const titleLH = Math.round(titleFit.size * 1.16);
    const subLH = subFit ? Math.round(subFit.size * 1.2) : 0;
    const gap = subFit ? Math.round(titleFit.size * 0.22) : 0;
    const widest = Math.max(
      ...titleFit.lines.map((l) => measureAt(titleFit.size)(l)),
      ...(subFit ? subFit.lines.map((l) => measureAt(subFit.size)(l)) : [0])
    );
    const block = {
      w: Math.ceil(widest),
      h: titleFit.lines.length * titleLH + (subFit ? gap + subFit.lines.length * subLH : 0),
    };
    return { titleFit, subFit, titleLH, subLH, gap, block };
  };
  /** Layout at the largest title size whose block fits `maxBlockH` (never below the readable minimum). */
  const compactLayout = (titleStart: number, withSubtitle = true) => {
    let size = Math.max(titleStart, MIN_TITLE);
    let layout = layoutAt(size, withSubtitle);
    while (size > MIN_TITLE && layout.block.h > maxBlockH) {
      size = Math.max(MIN_TITLE, size - 2);
      layout = layoutAt(size, withSubtitle);
    }
    return layout;
  };

  const analysis = await analyzeScene(bannerBytes);
  const zonesPct = {
    topPct: topZonePercent(zones.logoCount),
    bottomPct: bottomZonePercent(zones.hasDetailsLine),
  };
  const fallbackStats = { edge: 0, skin: 0, meanLum: 128, lumSpread: 0 };

  // First choice: the text sits centred in the band under the logo strip. The band is
  // tightened step by step, and also to end just above the highest head, so a smaller
  // centred headline above the people beats a tiny one pushed into a corner. The
  // subtitle is dropped only as a last resort, so the headline never lands on a face.
  let best: { layout: ReturnType<typeof layoutAt>; placement: Placement } | null = null;
  let topThird = false;
  let droppedSubtitle = false;
  {
    const yTop = Math.round((H * zonesPct.topPct) / 100) + Math.round(H * 0.02);
    const { heads: headAreas, bodies: bodyAreas } = splitPeople(padded);
    const limits = cfg.bandLimits.map((f) => Math.round(H * f));
    if (headAreas.length) {
      const headTop = Math.min(...headAreas.map((r) => r.y));
      limits.push(Math.round(headTop - H * 0.01));
    }
    limits.sort((a, b) => b - a);
    // Hero composition: the text sits in the vertical middle of the picture, where the
    // scene is kept calm. If a person is there, it falls back to the top band below.
    if (zones.composition === "hero_center") {
      maxBlockH = Math.round(H * 0.3);
      const layout = compactLayout(Math.round(H * 0.12));
      const rect = {
        x: Math.round((W - layout.block.w) / 2),
        y: Math.round((H - layout.block.h) / 2),
        w: layout.block.w,
        h: layout.block.h,
      };
      if (
        rect.y >= yTop &&
        rect.y + rect.h <= H * (1 - zonesPct.bottomPct / 100) - H * 0.02 &&
        overlapFraction(rect, headAreas) === 0 &&
        overlapFraction(rect, bodyAreas) <= 0.05
      ) {
        best = {
          layout,
          placement: {
            x: rect.x,
            y: rect.y,
            align: "center",
            stats: analysis ? regionStats(analysis, rect) : fallbackStats,
            overlap: 0,
            bodyOverlap: 0,
          },
        };
        topThird = true;
      }
    }
    search: for (const withSubtitle of best ? [] : subtitle ? [true, false] : [true]) {
      for (const limit of limits) {
        maxBlockH = limit - yTop;
        if (maxBlockH < MIN_TITLE * 1.2) continue;
        const layout = compactLayout(Math.round(H * 0.105), withSubtitle);
        if (layout.block.h > maxBlockH) continue;
        const rect = {
          x: Math.round((W - layout.block.w) / 2),
          y: yTop,
          w: layout.block.w,
          h: layout.block.h,
        };
        const overlap = overlapFraction(rect, headAreas);
        const bodyOverlap = overlapFraction(rect, bodyAreas);
        if (overlap === 0 && bodyOverlap <= 0.05) {
          best = {
            layout,
            placement: {
              x: rect.x,
              y: rect.y,
              align: "center",
              stats: analysis ? regionStats(analysis, rect) : fallbackStats,
              overlap,
              bodyOverlap,
            },
          };
          topThird = true;
          if (!withSubtitle) {
            droppedSubtitle = true;
            console.warn("Subtitle dropped: no room above the people");
          }
          break search;
        }
      }
    }
    maxBlockH = H * 0.26;
  }

  // Otherwise: biggest text first; if it cannot avoid the people, try smaller text
  // (never below the readable minimum).
  // Big and confident: the headline is the first thing read on a flyer.
  const startSize = Math.round(H * 0.125);
  for (const factor of topThird ? [] : [1, 0.85, 0.72, 0.6]) {
    const layout = compactLayout(Math.max(Math.round(startSize * factor), MIN_TITLE));
    const placement = analysis
      ? pickPlacement(analysis, W, H, layout.block, zonesPct, padded)
      : { x: Math.round((W - layout.block.w) / 2), y: Math.round(H * 0.16), align: "center" as Align, stats: fallbackStats, overlap: 0, bodyOverlap: 0 };
    const better =
      !best ||
      placement.overlap < best.placement.overlap ||
      (placement.overlap === best.placement.overlap && placement.bodyOverlap < best.placement.bodyOverlap);
    if (better) best = { layout, placement };
    // Good enough: no head covered and at most a small part over bodies.
    if (placement.overlap === 0 && placement.bodyOverlap <= BODY_OVERLAP_OK) {
      best = { layout, placement };
      break;
    }
  }
  const { layout, placement } = best!;
  if (placement.overlap > 0) console.warn("Headline could not avoid a head; overlap share:", placement.overlap);
  const { titleFit, subFit, titleLH, subLH, gap, block } = layout;

  // Text always sits on a dark translucent box with white ink (same family as the
  // details line), so contrast never depends on the picture behind it.
  const ink = "#FFFFFF";
  const scrimColor = "#08121E";

  // Margin of the text layer (room for the soft shadow); the dark boxes are drawn separately.
  const pad = Math.max(6, Math.round(titleFit.size * 0.2));
  const canvas = createCanvas(block.w + pad * 2, block.h + pad * 2);
  const g = canvas.getContext("2d");
  (g as unknown as { direction: string }).direction = "rtl";
  g.textBaseline = "top";
  g.shadowColor = "rgba(0,0,0,0.55)";
  g.shadowBlur = Math.round(titleFit.size * 0.12);
  g.fillStyle = ink;
  const anchorX = pad + block.w / 2;
  g.textAlign = "center";
  let cy = pad;
  g.font = `${font.weight} ${titleFit.size}px ${font.stack}`;
  for (const line of titleFit.lines) {
    g.fillText(line, anchorX, cy);
    cy += titleLH;
  }
  if (subFit) {
    cy += gap;
    g.font = `${font.weight} ${subFit.size}px ${font.stack}`;
    g.globalAlpha = 0.96;
    g.fillStyle = "#FFE6CF";
    for (const line of subFit.lines) {
      g.fillText(line, anchorX, cy);
      cy += subLH;
    }
  }

  // The transparent boxes hug the text: a snug padding all round, no wide halo. When the
  // subtitle is much narrower than the title each gets its own box, so neither has empty
  // space at the sides.
  const widthOf = (lines: string[], size: number) => Math.max(...lines.map((l) => measureAt(size)(l)));
  const titleW = widthOf(titleFit.lines, titleFit.size);
  const titleH = titleFit.lines.length * titleLH;
  const subW = subFit ? widthOf(subFit.lines, subFit.size) : 0;
  const subH = subFit ? subFit.lines.length * subLH : 0;
  const centreX = placement.x + block.w / 2;
  const boxAround = (w: number, top: number, h: number, size: number) => ({
    x: centreX - w / 2 - size * 0.4,
    y: top - size * 0.2,
    w: w + size * 0.8,
    h: h + size * 0.36,
    r: Math.min(size * 0.4, (h + size * 0.36) / 2),
  });
  const boxes: { x: number; y: number; w: number; h: number; r: number }[] = [];
  if (!subFit || subW / titleW >= 0.72) {
    boxes.push(boxAround(Math.max(titleW, subW), placement.y, titleH + (subFit ? gap + subH : 0), titleFit.size));
  } else {
    boxes.push(boxAround(titleW, placement.y, titleH, titleFit.size));
    boxes.push(boxAround(subW, placement.y + titleH + gap, subH, subFit.size));
  }
  const feather = 3;
  const overlays: OverlayOptions[] = boxes.map((bx) => {
    const x = Math.min(Math.max(feather, Math.round(bx.x)), W - feather - Math.round(bx.w));
    const y = Math.min(Math.max(feather, Math.round(bx.y)), H - feather - Math.round(bx.h));
    return {
      input: scrimSvg(Math.round(bx.w), Math.round(bx.h), feather, scrimColor, 0.6, Math.round(bx.r)),
      left: Math.max(0, x - feather),
      top: Math.max(0, y - feather),
    };
  });
  // A thin warm frame on the boxes: a designed badge instead of a plain dark label.
  for (const bx of boxes) {
    const x = Math.min(Math.max(feather, Math.round(bx.x)), W - feather - Math.round(bx.w));
    const y = Math.min(Math.max(feather, Math.round(bx.y)), H - feather - Math.round(bx.h));
    const sw = Math.max(2, Math.round(titleFit.size * 0.04));
    const bw = Math.round(bx.w);
    const bh = Math.round(bx.h);
    overlays.push({
      input: Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${bw}" height="${bh}">` +
          `<rect x="${sw / 2}" y="${sw / 2}" width="${bw - sw}" height="${bh - sw}" rx="${Math.round(bx.r)}" fill="none" stroke="${ACCENT}" stroke-opacity="0.95" stroke-width="${sw}"/></svg>`
      ),
      left: x,
      top: y,
    });
  }
  overlays.push({
    input: canvas.toBuffer("image/png"),
    left: Math.max(0, placement.x - pad),
    top: Math.max(0, placement.y - pad),
  });

  const out = await sharp(Buffer.from(bannerBytes)).composite(overlays).png().toBuffer();
  // Clean = no head covered, the subtitle kept, and at most a small part over bodies.
  // (A skin-tone check was tried as a backup for the people detector, but warm walls, wood
  // and sunsets read as skin, so it flagged nearly every scene and doubled the image calls.)
  const clean = placement.overlap === 0 && !droppedSubtitle && placement.bodyOverlap <= BODY_OVERLAP_OK;
  return { bytes: new Uint8Array(out), clean, skin: placement.stats.skin };
}

export async function drawHeadline(
  bannerBytes: Uint8Array,
  text: HeadlineText,
  zones: { logoCount: number; hasDetailsLine: boolean; composition?: string },
  people: Rect[] = []
): Promise<Uint8Array> {
  return (await renderHeadline(bannerBytes, text, zones, people)).bytes;
}

/**
 * Draws the headline and says whether it landed cleanly (no head covered, subtitle kept).
 * It never fails the banner: if the placement logic throws, it is retried once without the
 * people boxes, and if that also fails the scene is returned as it is (the logos and the
 * details line are still added by the caller). `clean` lets the caller ask for a new scene
 * when the picture left no good place for the text.
 */
export async function drawHeadlineReport(
  bannerBytes: Uint8Array,
  text: HeadlineText,
  zones: { logoCount: number; hasDetailsLine: boolean; composition?: string },
  people: Rect[] = []
): Promise<HeadlineReport> {
  try {
    return await renderHeadline(bannerBytes, text, zones, people);
  } catch (error) {
    console.warn("Headline drawing failed, retrying without people boxes:", error);
  }
  try {
    return await renderHeadline(bannerBytes, text, zones, []);
  } catch (error) {
    console.error("Headline drawing failed, keeping the scene without it:", error);
    return { bytes: bannerBytes, clean: true, skin: 0 };
  }
}

export async function drawHeadlineSafe(
  bannerBytes: Uint8Array,
  text: HeadlineText,
  zones: { logoCount: number; hasDetailsLine: boolean; composition?: string },
  people: Rect[] = []
): Promise<Uint8Array> {
  return (await drawHeadlineReport(bannerBytes, text, zones, people)).bytes;
}
