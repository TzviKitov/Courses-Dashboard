import sharp from "sharp";

/**
 * Makes the plain surround of a logo transparent.
 *
 * The background colour is read from the four corners; only pixels that touch the edge and look
 * like that colour are removed (a flood fill from the border), so white letters INSIDE the logo
 * stay. Logos that are already transparent, or whose corners disagree (a photo, a gradient), are
 * left as they are. Never throws: on any problem the original image comes back.
 */

const TOLERANCE = 38; // colour distance that still counts as "the background"
const SOFT = 70; // edge pixels up to this distance are made partly transparent

function dist(r: number, g: number, b: number, bg: readonly [number, number, number]): number {
  const dr = r - bg[0];
  const dg = g - bg[1];
  const db = b - bg[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

const HOLE_MAX = 0.015; // an enclosed background pocket is a "hole" only up to this share of the image
const BADGE_AREA = 0.1; // a solid shape bigger than this share of the image...
const BADGE_FILL = 0.6; // ...that fills this much of its box is a badge: its inner white is content

/**
 * Pockets of background colour that the edge fill could not reach, such as the inside of the letter
 * ם or ס, are made transparent too (marks them in `removed`). Not inside a solid badge, where white
 * lettering is part of the logo.
 */
function clearEnclosedHoles(
  data: Uint8Array,
  width: number,
  height: number,
  bg: readonly [number, number, number],
  removed: Uint8Array
): void {
  const n = width * height;
  const label = new Int32Array(n); // 0 none, >0 pocket id, <0 ink component id
  const label2 = (p: number) => label[p];
  const isBg = (p: number) => dist(data[p * 4], data[p * 4 + 1], data[p * 4 + 2], bg) <= TOLERANCE;
  const flood = (start: number, want: (p: number) => boolean, id: number) => {
    const st = [start];
    label[start] = id;
    const members: number[] = [];
    let minX = width, maxX = 0, minY = height, maxY = 0;
    while (st.length) {
      const p = st.pop() as number;
      members.push(p);
      const x = p % width;
      const y = (p - x) / width;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      const nb = [x > 0 ? p - 1 : -1, x < width - 1 ? p + 1 : -1, y > 0 ? p - width : -1, y < height - 1 ? p + width : -1];
      for (const q of nb) {
        if (q >= 0 && !label[q] && !removed[q] && want(q)) {
          label[q] = id;
          st.push(q);
        }
      }
    }
    return { members, box: (maxX - minX + 1) * (maxY - minY + 1) };
  };

  // pockets (background-coloured, not removed) and ink components (everything else not removed)
  const pockets: { members: number[] }[] = [];
  const ink: { area: number; box: number }[] = [];
  for (let p = 0; p < n; p++) {
    if (removed[p] || label[p]) continue;
    if (isBg(p)) {
      pockets.push({ members: flood(p, isBg, pockets.length + 1).members });
    } else {
      const r = flood(p, (q) => !isBg(q), -(ink.length + 1));
      ink.push({ area: r.members.length, box: r.box });
    }
  }
  for (let i = 0; i < pockets.length; i++) {
    const m = pockets[i].members;
    if (m.length / n > HOLE_MAX) continue;
    // the ink around the pocket
    let enclosing = -1;
    for (const p of m) {
      const x = p % width;
      const nbs = [x > 0 ? p - 1 : -1, x < width - 1 ? p + 1 : -1, p >= width ? p - width : -1, p + width < n ? p + width : -1];
      for (const q of nbs) if (q >= 0 && label2(q) < 0) { enclosing = -label2(q) - 1; break; }
      if (enclosing >= 0) break;
    }
    const c = enclosing >= 0 ? ink[enclosing] : undefined;
    if (c && c.area / n > BADGE_AREA && c.area / c.box > BADGE_FILL) continue;
    for (const p of m) removed[p] = 1;
  }
}

/** RGBA pixels in, RGBA pixels out (same size). Returns null when nothing should change. */
export function clearBackground(
  data: Uint8Array,
  width: number,
  height: number
): Uint8Array | null {
  const n = width * height;
  if (width < 4 || height < 4) return null;

  // already transparent? (a real alpha channel in use)
  let see = 0;
  for (let i = 0; i < n; i++) if (data[i * 4 + 3] < 250) see++;
  if (see / n > 0.02) return null;

  // background colour from the four corners (each a small 3x3 patch)
  const patch = (x0: number, y0: number): [number, number, number] => {
    let r = 0, g = 0, b = 0, c = 0;
    for (let y = y0; y < y0 + 3; y++) {
      for (let x = x0; x < x0 + 3; x++) {
        const o = (y * width + x) * 4;
        r += data[o]; g += data[o + 1]; b += data[o + 2]; c++;
      }
    }
    return [r / c, g / c, b / c];
  };
  const corners = [patch(0, 0), patch(width - 3, 0), patch(0, height - 3), patch(width - 3, height - 3)];
  const bg: [number, number, number] = [
    corners.reduce((s, c) => s + c[0], 0) / 4,
    corners.reduce((s, c) => s + c[1], 0) / 4,
    corners.reduce((s, c) => s + c[2], 0) / 4,
  ];
  if (corners.some((c) => dist(c[0], c[1], c[2], bg) > TOLERANCE)) return null;

  // flood fill from every border pixel through background-like pixels
  const removed = new Uint8Array(n);
  const stack: number[] = [];
  const push = (x: number, y: number) => {
    const p = y * width + x;
    if (removed[p]) return;
    const o = p * 4;
    if (dist(data[o], data[o + 1], data[o + 2], bg) > TOLERANCE) return;
    removed[p] = 1;
    stack.push(p);
  };
  for (let x = 0; x < width; x++) { push(x, 0); push(x, height - 1); }
  for (let y = 0; y < height; y++) { push(0, y); push(width - 1, y); }
  while (stack.length) {
    const p = stack.pop() as number;
    const x = p % width;
    const y = (p - x) / width;
    if (x > 0) push(x - 1, y);
    if (x < width - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < height - 1) push(x, y + 1);
  }

  let count = 0;
  for (let i = 0; i < n; i++) count += removed[i];
  if (count / n < 0.03) return null; // nothing worth removing
  if (count / n > 0.995) return null; // the logo is the same colour as its surround: keep it

  clearEnclosedHoles(data, width, height, bg, removed);

  const out = new Uint8Array(data);
  for (let p = 0; p < n; p++) {
    const o = p * 4;
    if (removed[p]) {
      out[o + 3] = 0;
      continue;
    }
    // soft edge: a pixel next to the removed area that is only a little different from the
    // background is partly transparent (removes the pale halo)
    const x = p % width;
    const y = (p - x) / width;
    const next =
      (x > 0 && removed[p - 1]) ||
      (x < width - 1 && removed[p + 1]) ||
      (y > 0 && removed[p - width]) ||
      (y < height - 1 && removed[p + width]);
    if (next) {
      const d = dist(data[o], data[o + 1], data[o + 2], bg);
      if (d < SOFT) {
        const a = Math.max(0, Math.min(1, (d - TOLERANCE) / (SOFT - TOLERANCE)));
        out[o + 3] = Math.round(255 * a);
      }
    }
  }
  return out;
}

/** The logo as a PNG with a transparent surround, trimmed to the logo itself. */
export async function removeLogoBackground(input: Uint8Array | Buffer): Promise<Buffer> {
  const original = Buffer.from(input);
  try {
    const { data, info } = await sharp(original, { density: 144 })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const cleared = clearBackground(data, info.width, info.height);
    if (!cleared) return original;
    return await sharp(Buffer.from(cleared), {
      raw: { width: info.width, height: info.height, channels: 4 },
    })
      .trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 1 })
      .png({ compressionLevel: 9 })
      .toBuffer();
  } catch (err) {
    console.error("logo background removal failed, keeping the original:", err);
    return original;
  }
}
