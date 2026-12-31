/** An activity cannot end before it starts. Used by the create form and by the create API. */

export const END_DATE_ERROR = "תאריך הסיום לפני תאריך הפתיחה";
export const END_TIME_ERROR = "שעת הסיום צריכה להיות אחרי שעת ההתחלה";

/** Both dates are "YYYY-MM-DD" (or empty). The same day is fine. */
export function isEndDateBeforeStart(start?: string | null, end?: string | null): boolean {
  return Boolean(start && end && end < start);
}

/** `time` is "HH:MM-HH:MM"; a single time or free text passes. Ending at midnight is allowed. */
export function isEndTimeNotAfterStart(time?: string | null): boolean {
  const match = /^(\d{2}:\d{2})-(\d{2}:\d{2})$/.exec(time ?? "");
  if (!match) return false;
  const [, start, end] = match;
  return end !== "00:00" && end <= start;
}

export function scheduleError(start?: string | null, end?: string | null, time?: string | null): string | null {
  if (isEndDateBeforeStart(start, end)) return END_DATE_ERROR;
  if (isEndTimeNotAfterStart(time)) return END_TIME_ERROR;
  return null;
}
