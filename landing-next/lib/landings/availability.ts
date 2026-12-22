import type { CourseType } from "@/types/course";
import { tr, type Lang } from "@/lib/i18n";

/** Calendar date in Israel (YYYY-MM-DD), matching gallery availability filters. */
export function calendarDateInIsrael(now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
}

export type LandingAvailabilityStatus = "open" | "year_round" | "registration_closed" | "ended";

/**
 * Per-course status aligned with the gallery availability filter:
 * ended → end_date before today
 * year_round → courseType is year_round and not ended
 * open → everything else that is still running
 *
 * "open_from" is a filter predicate (date picker), not a course state.
 */
export function getLandingAvailabilityStatus(opts: {
  startDate?: string | null;
  endDate?: string | null;
  courseType?: string | null;
}): LandingAvailabilityStatus {
  const today = calendarDateInIsrael();
  if (opts.endDate && opts.endDate < today) return "ended";
  if (opts.courseType === "year_round") return "year_round";
  // The opening date has passed: the activity started, registration through the site is closed.
  if (opts.startDate && opts.startDate < today) return "registration_closed";
  return "open";
}

export const AVAILABILITY_STATUS_LABEL: Record<
  LandingAvailabilityStatus,
  string
> = {
  open: "פתוח",
  year_round: "מענה (פתוח כל השנה)",
  registration_closed: "ההרשמה נסגרה",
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
 * What a visitor can do on the page:
 * - "ended": the end date has passed (the activity is over);
 * - "closed": the opening date has passed but the activity is not over, so registration
 *   through the site is closed (the guide can still add people by hand);
 * - "open": otherwise. A מענה open all year (no dates, or type year_round) stays open.
 * Used by the landing page and the registration API, so they always agree.
 */
export type RegistrationState = "open" | "closed" | "ended";

export function getRegistrationState(
  opts: { startDate?: string | null; endDate?: string | null; courseType?: string | null },
  now = new Date()
): RegistrationState {
  const today = calendarDateInIsrael(now);
  if (opts.endDate && opts.endDate < today) return "ended";
  if (opts.courseType === "year_round") return "open";
  if (opts.startDate && opts.startDate < today) return "closed";
  return "open";
}

/** Today is the last day people can register: tomorrow the page is closed. */
export function isLastRegistrationDay(
  opts: { startDate?: string | null; endDate?: string | null; courseType?: string | null },
  now = new Date()
): boolean {
  return opts.startDate === calendarDateInIsrael(now) && getRegistrationState(opts, now) === "open" && opts.courseType !== "year_round";
}

/** Kept for callers that only know the end date. */
export function isRegistrationClosed(endDate?: string | null, now = new Date()): boolean {
  return getRegistrationState({ endDate }, now) === "ended";
}

export const REGISTRATION_CLOSED_TITLE = "ההרשמה סגורה";
