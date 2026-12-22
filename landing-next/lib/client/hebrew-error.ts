/**
 * Technical messages ("Failed to fetch", "GEMINI_API_KEY is missing") mean nothing to a guide.
 * Keep a message that is already written in Hebrew or Arabic, otherwise use the fallback.
 */
export function hebrewError(err: unknown, fallback: string): string {
  const message = err instanceof Error ? err.message : typeof err === "string" ? err : "";
  return /[\u0590-\u05FF\u0600-\u06FF]/.test(message) ? message : fallback;
}
