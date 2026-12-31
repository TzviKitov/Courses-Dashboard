export const MAX_INTERVIEW_ANSWER = 2000;
/** The free "notes from the interview" box, next to the guide's questions. */
export const NOTES_KEY = "_notes";

/** Keep only short text values under simple keys. */
export function cleanInterviewAnswers(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>).slice(0, 30)) {
    if (/^[a-z0-9_-]{1,24}$/i.test(key) && typeof value === "string" && value) out[key] = value.slice(0, MAX_INTERVIEW_ANSWER);
  }
  return out;
}
