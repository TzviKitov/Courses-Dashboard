import type { CourseType } from "@/types/course";
import { tr, type Lang } from "@/lib/i18n";

/** Calendar date in Israel (YYYY-MM-DD), matching gallery availability filters. */
export function calendarDateInIsrael(now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
}

export type LandingAvailabilityStatus = "open" | "year_round" | "ended";

/**
 * Per-course status aligned with the gallery availability filter:
 * ended → end_date before today
 * year_round → courseType is year_round and not ended
 * open → everything else that is still running
 *
 * "open_from" is a filter predicate (date picker), not a course state.
 */
export function getLandingAvailabilityStatus(opts: {
  endDate?: string | null;
  courseType?: string | null;
}): LandingAvailabilityStatus {
  const today = calendarDateInIsrael();
  if (opts.endDate && opts.endDate < today) return "ended";
  if (opts.courseType === "year_round") return "year_round";
  return "open";
}

export const AVAILABILITY_STATUS_LABEL: Record<
  LandingAvailabilityStatus,
  string
> = {
  open: "פתוח",
  year_round: "מענה (פתוח כל השנה)",
  ended: "הסתיים",
};

/** The status label in the visitor's language; Hebrew is exactly AVAILABILITY_STATUS_LABEL. */
export function getAvailabilityStatusLabel(
  status: LandingAvailabilityStatus,
  lang: Lang = "he"
): string {
  return lang === "he" ? AVAILABILITY_STATUS_LABEL[status] : tr(lang, `status.${status}`);
}

export function isCourseType(value: string | null | undefined): value is CourseType {
  return value === "one_time" || value === "training" || value === "year_round";
}

/**
 * Registration is closed once the end date has passed (the activity is over). An activity with
 * no end date (a "מענה" open all year) stays open. Used on the landing page and by the
 * registration API, so the page and the server agree.
 */
export function isRegistrationClosed(endDate?: string | null, now = new Date()): boolean {
  if (!endDate) return false;
  return endDate < calendarDateInIsrael(now);
}

export const REGISTRATION_CLOSED_TITLE = "ההרשמה סגורה";
export const REGISTRATION_CLOSED_TEXT = "הפעילות הסתיימה ולכן אי אפשר להירשם אליה יותר. אפשר לחפש מענה דומה בגלריה.";
