/** Which part of the landing-page picture is shown: a point in percent, and how much it is enlarged. */
export interface ImageFocus {
  x: number;
  y: number;
  zoom: number;
}

export const MAX_ZOOM = 2.5;
export const CENTER: ImageFocus = { x: 50, y: 50, zoom: 1 };

const clamp = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v * 100) / 100)) : fallback;

/** A stored or received value made safe; undefined when it is just the centre. */
export function cleanFocus(value: unknown): ImageFocus | undefined {
  if (!value || typeof value !== "object") return undefined;
  const v = value as Record<string, unknown>;
  const focus = { x: clamp(v.x, 0, 100, 50), y: clamp(v.y, 0, 100, 50), zoom: clamp(v.zoom, 1, MAX_ZOOM, 1) };
  return focus.x === 50 && focus.y === 50 && focus.zoom === 1 ? undefined : focus;
}

export function focusStyle(value: unknown): { objectPosition: string; transform?: string; transformOrigin?: string } | undefined {
  const f = cleanFocus(value);
  if (!f) return undefined;
  const point = `${f.x}% ${f.y}%`;
  return { objectPosition: point, ...(f.zoom > 1 ? { transform: `scale(${f.zoom})`, transformOrigin: point } : {}) };
}

/** The new point after dragging the picture by (dx, dy) pixels inside a box. */
export function dragFocus(
  from: ImageFocus,
  dx: number,
  dy: number,
  box: { width: number; height: number },
  image: { width: number; height: number }
): ImageFocus {
  if (!box.width || !box.height || !image.width || !image.height) return from;
  const cover = Math.max(box.width / image.width, box.height / image.height);
  // how much of the enlarged picture is outside the box, on each side
  const spareX = image.width * cover * from.zoom - box.width;
  const spareY = image.height * cover * from.zoom - box.height;
  const move = (at: number, by: number, spare: number) =>
    spare < 1 ? at : Math.min(100, Math.max(0, at - (by / spare) * 100));
  return { ...from, x: move(from.x, dx, spareX), y: move(from.y, dy, spareY) };
}

/** The position chosen during creation, if it was chosen for the picture that is there now. */
export function focusFor(assets?: { background_url?: string; background_focus?: ImageFocus & { url: string } }): ImageFocus | undefined {
  const f = assets?.background_focus;
  return f && f.url === assets?.background_url ? f : undefined;
}
