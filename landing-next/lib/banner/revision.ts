import type { GoogleGenAI } from "@google/genai";

/**
 * The one AI correction round must be understood. A short Hebrew note like "רק בנים" is easy
 * for a person and easy for an image model to ignore. So the note is turned into explicit,
 * unambiguous English picture instructions, in two layers:
 *  1. fixed rules for the requests people make most (boys only, girls only, no people,
 *     brighter, darker, more colourful, calmer, a colour), which never depend on a model;
 *  2. a text model that rewrites anything else into the same kind of instruction.
 */

type Rule = { test: RegExp; directive: string };

const RULES: Rule[] = [
  {
    test: /בלי\s*(אנשים|אדם|נערים|בני נוער|דמויות)|ללא\s*(אנשים|אדם|דמויות)|no\s*people/i,
    directive: "Show NO people at all: no faces, no hands, no silhouettes. An empty, inviting scene or objects only.",
  },
  {
    test: /(יותר\s*)?(בהיר|בהירה|מואר|מוארת|light(er)?|bright(er)?)/i,
    directive: "Make the whole picture clearly brighter, with soft daylight and light colours.",
  },
  {
    test: /(יותר\s*)?(כהה|כהים|אפל|dark(er)?)/i,
    directive: "Make the picture clearly darker and moodier, with low light.",
  },
  {
    test: /(יותר\s*)?(צבעוני|צבעונית|colou?rful)/i,
    directive: "Make the picture much more colourful, with rich saturated colours.",
  },
  {
    test: /(פחות|בלי)\s*(עמוס|רעש|רועש|פרטים)|יותר\s*(שקט|פשוט|נקי)|calm|simpler/i,
    directive: "Make the picture simpler and calmer: fewer objects, a clean background, lots of empty space.",
  },
];

const COLORS: [RegExp, string][] = [
  [/ירוק/, "green"],
  [/כחול/, "blue"],
  [/אדום/, "red"],
  [/כתום/, "orange"],
  [/צהוב/, "yellow"],
  [/סגול/, "purple"],
  [/ורוד/, "pink"],
];

const BOYS_ONLY =
  "Show ONLY male teenagers or young men. Every single person in the picture is male. There are NO girls or women anywhere, not in the foreground and not in the background.";
const GIRLS_ONLY =
  "Show ONLY female teenagers or young women. Every single person in the picture is female. There are NO boys or men anywhere, not in the foreground and not in the background.";

/** "Only boys" / "only girls", including the negated forms ("without girls"). */
function genderDirective(note: string): string | null {
  const male = "(בנים|נערים|גברים|בחורים)";
  const female = "(בנות|נערות|נשים|בחורות)";
  if (new RegExp(`(בלי|ללא)\\s*${female}`).test(note) && !new RegExp(`(בלי|ללא)\\s*${male}`).test(note)) return BOYS_ONLY;
  if (new RegExp(`(בלי|ללא)\\s*${male}`).test(note) && !new RegExp(`(בלי|ללא)\\s*${female}`).test(note)) return GIRLS_ONLY;
  const hasMale = new RegExp(male).test(note) || /only\s*boys/i.test(note);
  const hasFemale = new RegExp(female).test(note) || /only\s*girls/i.test(note);
  if (hasMale && !hasFemale) return BOYS_ONLY;
  if (hasFemale && !hasMale) return GIRLS_ONLY;
  return null; // both groups named, or neither
}

/** Instructions from the fixed rules; empty when the note matches none. */
export function ruleDirectives(note: string): string[] {
  const out: string[] = [];
  const gender = genderDirective(note);
  if (gender) out.push(gender);
  for (const rule of RULES) {
    if (rule.test.test(note)) out.push(rule.directive);
  }
  // "bigger/other" colour requests: only when a colour is named next to "more" or "in"
  for (const [re, name] of COLORS) {
    if (re.test(note) && /(יותר|בצבע|עם|שיהיה|הרבה)/.test(note)) {
      out.push(`Make ${name} the dominant colour of the picture.`);
      break;
    }
  }
  return out;
}

const TEXT_MODEL = process.env.GEMINI_TEXT_MODEL || "gemini-3.5-flash";

/** Ask the text model to rewrite the note as picture instructions; null when it fails. */
async function modelDirective(client: GoogleGenAI, note: string): Promise<string | null> {
  try {
    const response = await client.models.generateContent({
      model: TEXT_MODEL,
      contents: [
        {
          role: "user",
          parts: [
            {
              text:
                "A user of a flyer tool wrote a short correction (Hebrew) for an AI-generated photograph of teenagers at a youth activity. " +
                "Rewrite it as 1 to 3 short, explicit, literal English instructions for an image generator. " +
                "State exactly what must be in the picture and, when relevant, what must NOT be (for example who appears, how many, colours, light, setting). " +
                "Never mention writing or text in the image. No preamble, no quotes, no bullet characters. Correction: " +
                note,
            },
          ],
        },
      ],
      config: { temperature: 0, maxOutputTokens: 200 },
    });
    const text = ((response as { text?: string }).text ?? "").replace(/\s+/g, " ").trim();
    return text ? text.slice(0, 400) : null;
  } catch (error) {
    console.warn("Revision interpretation failed:", error instanceof Error ? error.message.slice(0, 160) : error);
    return null;
  }
}

/**
 * The text that goes into the image prompt for a correction: the user's own words plus the
 * explicit instructions. Falls back to the fixed rules alone when the model is unavailable.
 */
export async function buildRevisionText(
  note: string,
  client: GoogleGenAI | null,
  timeoutMs = 9000
): Promise<string> {
  if (!note) return "";
  const rules = ruleDirectives(note);
  let modelPart: string | null = null;
  if (client) {
    modelPart = await Promise.race([
      modelDirective(client, note),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ]);
  }
  const parts = [...rules];
  if (modelPart && !rules.length) parts.push(modelPart);
  else if (modelPart) parts.push(modelPart);
  return [`User's words (Hebrew): "${note}"`, ...parts].join(" ").slice(0, 900);
}
