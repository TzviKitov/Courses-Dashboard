import {
  buildColorPrompt,
  buildVisualStylesPrompt,
} from "../../constants/design-guide";
import type { DesignPreferences as GuideDesignPreferences } from "../../types/course";
import { reservedZonesPrompt } from "../logos/reserved-bands";

/**
 * Prompts for the two images of a course. Both ask for a picture with no writing at
 * all: the headline, the details line and the partner logos are drawn in code
 * (lib/banner/headline.ts, lib/logos), because the image model garbles Hebrew,
 * repeats the headline and puts text over people.
 *
 * The guide texts shown in the create form (when to choose, accessibility notes)
 * are UI help and are not sent to the model. Prompt wording was tuned with
 * scripts/banner-lab.ts; two things to know before editing:
 * - digits, "%" and capitalised labels in the prompt get drawn into the image;
 * - a font name in the prompt gets printed on clothes.
 */

/** The course fields the prompts use. */
export interface BannerCourse {
  title_he: string;
  subtitle_he: string;
}

export interface ArtDirection {
  visualStyles: string;
  /** Where the main subject goes and where calm space is left for the text. */
  composition: string;
  colors: string;
  backgroundSubject: string;
}

const COMPOSITION: Record<string, string> = {
  free: "a calm, atmospheric, uncluttered scene with generous quiet space; any subject stays toward the edges",
  pyramid: "one continuous photograph: the main subject and every face in the lower two thirds of the frame, with the natural background (sky, trees or wall) continuing above them to the top edge in the same focus and lighting, with nothing important up there",
  hero_center: "a gently soft, atmospheric scene with shallow depth of field; the middle of the frame is calm and uncluttered, with no people and no sharp objects, because a large headline is placed there; any subject or detail stays toward the edges",
  modular_grid: "two rows of three equal photo tiles, each a simple shot with one or two people, that all sit in the lower half of the frame, with generous plain empty background wall around them; the whole upper part of the frame down to the middle is bare wall only (no tiles, no pictures, no people) in the same focus and lighting, and the tiles never reach the top edge",
};

export function buildArtDirection(design?: GuideDesignPreferences): ArtDirection {
  const compositionId = design?.compositions?.[0] || "pyramid";
  const bg = design?.background_prompt;
  let backgroundSubject = "Surprise me with a distinctive, on-theme visual concept for the course.";
  if (compositionId === "free" && design?.free_brief?.trim()) {
    backgroundSubject = design.free_brief.trim();
  } else if (bg?.mode === "free_text" && bg.text?.trim()) {
    backgroundSubject = bg.text.trim();
  } else if (bg?.mode === "inspiration") {
    backgroundSubject =
      "Match the style, mood, lighting and colors of the attached reference image. Do not copy anything written on it.";
  }
  return {
    visualStyles: buildVisualStylesPrompt(design?.visual_styles || ["realistic"]),
    composition: COMPOSITION[compositionId] ?? COMPOSITION.pyramid,
    colors: buildColorPrompt({
      colorMode: design?.color_mode || "surprise",
      paletteIds: design?.palette_ids,
      manualColors: design?.manual_colors,
    }),
    backgroundSubject,
  };
}

/** Longest correction note accepted from the user. */
export const MAX_REVISION_NOTE = 300;

/** Clean a user's one-time correction note; "" when there is nothing usable. */
export function cleanRevisionNote(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/[\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_REVISION_NOTE);
}

/**
 * The user's one-time correction, as a prompt line ("" when none). `note` is either the raw
 * note or the text built by lib/banner/revision (the user's words plus explicit instructions).
 * It is a hard requirement: it wins over the style, people and composition lines below.
 */
function revisionLine(note?: string): string {
  const clean = typeof note === "string" ? note.replace(/[\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 900) : "";
  return clean
    ? `MANDATORY CHANGE requested by the user. It overrides every style, people and composition instruction below, and the picture must visibly follow it. It never asks for writing in the image. ${clean}
`
    : "";
}

/** Prompt for the landing-page hero background. */
export function buildBackgroundPrompt(
  course: BannerCourse,
  art: ArtDirection,
  brandColorDesc: string,
  revisionNote?: string
): string {
  return `Create a 16:9 professional background image for a course landing page.

GOAL: Hero background for a course about "${course.title_he}". The image contains no writing of any kind.

BACKGROUND CONCEPT: ${art.backgroundSubject}
${revisionLine(revisionNote)}
SUBJECT: Visual elements that represent the course theme. Text is overlaid on top of this image later.

CONTEXT: Youth and young adults, professional education, trustworthy brand tone.

LAYOUT / COMPOSITION: ${art.composition}
- Calm, uncluttered areas for the text overlay; interesting but not busy; subtle, elegant details

STYLE:
- Visual: ${art.visualStyles}
- Color mood: ${art.colors}. The colors appear naturally in the scene, never as swatches, bars or strips
${brandColorDesc ? `- Brand overrides: ${brandColorDesc}` : ""}

RULES:
- No letters, numbers, words, logos or watermarks in any language. Signs, screens, boards, posters, books and papers are blank or show abstract shapes only
- A reference image, if attached, sets only mood, colors and style: never copy anything written on it
- One continuous full-bleed photograph, in focus from edge to edge: no blurred band, fade, frame, border, panel or transparent strip along any edge
- Professional, polished look

OUTPUT: One high-quality 16:9 image, no writing.`;
}

/** Prompt for the banner scene: the headline, details line and logos are added in code. */
export function buildBannerScenePrompt(opts: {
  course: BannerCourse;
  art: ArtDirection;
  brandColorDesc: string;
  logoCount: number;
  hasDetailsLine: boolean;
  revisionNote?: string;
}): string {
  const { course, art, brandColorDesc, hasDetailsLine, revisionNote } = opts;
  // The top third is covered by the composition line; only the details line zone is added.
  const zonesLine = reservedZonesPrompt(0, hasDetailsLine);
  return `Create a professional 16:9 marketing image for a course or group for youth and young adults, about "${course.title_he}".

Concept: ${art.backgroundSubject}
${revisionLine(revisionNote)}Composition: ${art.composition}
Style: ${art.visualStyles}
Color mood: ${art.colors}. The colors appear naturally in the scene, never as swatches, bars or strips
${brandColorDesc ? `Brand overrides: ${brandColorDesc}` : ""}
Mood: polished and trustworthy, atmospheric, interesting but never busy, with subtle elegant details. This one picture is also used as the background of the course web page.

Rules:
- The image contains no writing of any kind: no letters, numbers, logos or watermarks, and nothing written on clothing, signs, screens, posters or books
- Keep it simple and calm: one clear idea that carries the message at a glance. In any one shot show at most three people (one person is fine, and so is nobody when an object or a place tells the story better). No crowds, no clutter
- Every face and head stays fully visible and inside the frame
- One continuous full-bleed photograph: no blurred band, fade, frame, border or transparent strip along any edge
${zonesLine ? `- ${zonesLine}
` : ""}
Output: one high-quality 16:9 image.`;
}


/**
 * "Free creation": the image model designs the WHOLE flyer, Hebrew text included, the way a
 * strong professional flyer designer would. Only the partner logos are added afterwards in
 * code, so one corner is kept quiet for them.
 */
export function buildFreeFlyerPrompt(opts: {
  course: BannerCourse;
  detailsText: string;
  art: ArtDirection;
  brief: string;
  brandColorDesc: string;
  revisionNote?: string;
}): string {
  const { course, detailsText, art, brief, brandColorDesc, revisionNote } = opts;
  const subtitle = course.subtitle_he?.trim();
  return `You are a top professional flyer and poster designer who works in Hebrew. Design one finished, striking 16:9 flyer for a course or group for youth and young adults. Go bold and original: strong concept, confident typography, real hierarchy, a look worth stopping for. Do not play it safe and do not make a template.
${revisionLine(revisionNote)}
THE FLYER MUST CONTAIN THIS HEBREW TEXT, spelled exactly as given, correct right-to-left, large and perfectly legible:
- Main headline: "${course.title_he}"
${subtitle ? `- Subtitle: "${subtitle}"\n` : ""}${detailsText ? `- Details line (dates, days, time, place): "${detailsText}"\n` : ""}Write each of these once only, and add no other text, no invented words, no English filler.

CREATIVE DIRECTION FROM THE PERSON: ${brief || "None. Choose your own strong concept that fits the course theme."}
Style: ${art.visualStyles}
Color mood: ${art.colors}
${brandColorDesc ? `Brand overrides: ${brandColorDesc}` : ""}

Rules:
- Hebrew text is spelled exactly as written above, with correct letter shapes and direction
- Every face stays fully visible and inside the frame; at most three people
- Keep the top-left corner (about the top 14 percent of the height and the left 30 percent of the width) quiet and plain, because partner logos are added there afterwards
- No logos, watermarks or website addresses
- Edge to edge, no border or frame

Output: one high-quality 16:9 finished flyer.`;
}
