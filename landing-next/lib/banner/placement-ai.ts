import type { GoogleGenAI } from "@google/genai";

/** A rectangle as fractions of the image width and height. */
export interface FractionRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Model that finds the people. Measured on 30 saved real banner scenes: gemini-2.5-flash
 * answered "nobody" for 6 of them (4 wrongly), gemini-3.5-flash only for the 2 that really
 * have no people, and gemini-2.5-pro returned nothing usable.
 */
const TEXT_MODEL = process.env.GEMINI_TEXT_MODEL || "gemini-3.5-flash";

/**
 * Turn a model answer into people boxes. Accepts a JSON array of
 * {"box_2d":[ymin,xmin,ymax,xmax]} (0-1000, Gemini's detection format).
 * Invalid or tiny boxes are dropped.
 */
export function parsePeopleBoxes(raw: unknown): FractionRect[] {
  let value: unknown = raw;
  if (typeof raw === "string") {
    const match = raw.match(/\[[\s\S]*\]/);
    if (!match) return [];
    try {
      value = JSON.parse(match[0]);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(value)) return [];
  const boxes: FractionRect[] = [];
  for (const item of value) {
    const box = (item as { box_2d?: unknown })?.box_2d;
    if (!Array.isArray(box) || box.length !== 4 || !box.every((n) => typeof n === "number" && Number.isFinite(n))) continue;
    const [ymin, xmin, ymax, xmax] = (box as number[]).map((n) => Math.min(1000, Math.max(0, n)) / 1000);
    const w = xmax - xmin;
    const h = ymax - ymin;
    if (w < 0.02 || h < 0.03) continue;
    boxes.push({ x: xmin, y: ymin, w, h });
  }
  return boxes;
}

/** One attempt: the boxes, or null when the call failed. */
async function detectOnce(
  client: GoogleGenAI,
  imageBytes: Uint8Array,
  mimeType: string
): Promise<FractionRect[] | null> {
  try {
    const response = await client.models.generateContent({
      model: TEXT_MODEL,
      contents: [
        {
          role: "user",
          parts: [
            {
              text: 'Detect every person in this image, including small and partly visible ones, and people shown inside photos, tiles or frames that are part of the image. For each person return the bounding box of the whole visible person, from the top of the head to the lowest visible part. Reply with JSON only: [{"box_2d":[ymin,xmin,ymax,xmax]}] with values from 0 to 1000.',
            },
            { inlineData: { mimeType, data: Buffer.from(imageBytes).toString("base64") } },
          ],
        },
      ],
      config: { responseMimeType: "application/json", temperature: 0 },
    });
    const text = (response as { text?: string }).text;
    return parsePeopleBoxes(text ?? null);
  } catch (error) {
    console.warn("People detection call failed:", error instanceof Error ? error.message.slice(0, 160) : error);
    return null;
  }
}

/**
 * Ask a vision model for the bounding box of every person. The headline code keeps
 * the text off these boxes. A failed call (rate limit, overload) is retried with a short
 * wait, and an empty answer is asked once more, because the model sometimes misses people
 * that are plainly there. Empty only when nobody was found after that.
 */
export async function detectPeople(
  client: GoogleGenAI,
  imageBytes: Uint8Array,
  mimeType = "image/png"
): Promise<FractionRect[]> {
  let sawEmpty = false;
  for (let attempt = 1; attempt <= 4; attempt++) {
    const boxes = await detectOnce(client, imageBytes, mimeType);
    if (boxes && boxes.length > 0) return boxes;
    if (boxes && boxes.length === 0) {
      if (sawEmpty) return [];
      sawEmpty = true;
    } else {
      await new Promise((r) => setTimeout(r, 700 * attempt));
    }
  }
  console.warn("People detection gave no answer after retries; placing text without it");
  return [];
}
