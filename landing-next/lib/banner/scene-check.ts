import sharp from "sharp";

/**
 * Is `scene` the text-free picture that `banner` was made from (the banner is the same picture
 * with the headline, details line and logos drawn on it)?
 *
 * Both are shrunk and compared. A banner made on its own scene stays close to it over most of the
 * frame; two unrelated pictures do not; and two identical images (an uploaded flyer used for both
 * places) are not a scene, because the flyer already has its text. Only a real scene can be reused
 * to put new logos or details on.
 */
const W = 64;
const H = 36;

async function tiny(bytes: Uint8Array | Buffer): Promise<Uint8Array> {
  return sharp(Buffer.from(bytes))
    .resize(W, H, { fit: "fill" })
    .removeAlpha()
    .greyscale()
    .raw()
    .toBuffer();
}

export async function bannerIsOnScene(
  banner: Uint8Array | Buffer,
  scene: Uint8Array | Buffer
): Promise<boolean> {
  try {
    const [a, b] = await Promise.all([tiny(banner), tiny(scene)]);
    let close = 0;
    let same = 0;
    for (let i = 0; i < a.length; i++) {
      const d = Math.abs(a[i] - b[i]);
      if (d <= 24) close++;
      if (d <= 2) same++;
    }
    const closeShare = close / a.length;
    const sameShare = same / a.length;
    return closeShare >= 0.5 && sameShare < 0.995;
  } catch {
    return false;
  }
}
