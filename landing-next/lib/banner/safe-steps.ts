import { compositeLogosOntoBanner } from "../logos/composite-banner";
import { drawDetailsLine } from "../logos/details-line";

/**
 * The code-drawn steps after the scene is generated (details line, logos) must never throw
 * away a banner that already cost an AI call. Each one is tried, and if it fails the
 * banner is kept as it was before that step. The headline has the same protection in
 * drawHeadlineSafe (lib/banner/headline.ts).
 */

export async function drawDetailsLineSafe(
  bytes: Uint8Array,
  detailsText: string
): Promise<Uint8Array> {
  try {
    return await drawDetailsLine(bytes, detailsText);
  } catch (error) {
    console.error("Details line failed, keeping the banner without it:", error);
    return bytes;
  }
}

export async function compositeLogosSafe(
  bytes: Uint8Array,
  logos: Uint8Array[],
  people: { x: number; y: number; w: number; h: number }[] = []
): Promise<Uint8Array> {
  try {
    return await compositeLogosOntoBanner(bytes, logos, people);
  } catch (error) {
    try {
      return await compositeLogosOntoBanner(bytes, logos, []);
    } catch (second) {
      console.error("Logo overlay failed, keeping the banner without it:", error, second);
      return bytes;
    }
  }
}
